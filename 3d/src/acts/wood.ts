/** Felling: with the axe, the hatchet and the bow saw; and bringing down a dead snag, which is sounded first. */
import { between, bump, down, hand, path, ramp, swell, tool, type Act, type Clock, type Hands } from '../acts';
import { REST, type Hold } from '../hold';
import { clamp, mix } from '../kit';
import { play } from '../moves';
import type { Job } from './index';

/** The body of somebody chopping (79_01), all but the arms and feet. */
const BODY = ['py', 'px', 'pz', 'pyaw', 'proll', 'lean', 'twist', 'roll', 'nod', 'turn', 'tilt', 'fpL', 'fpR'] as const;
/** All there is to standing somewhere, but for the arms. */
const STANCE = ['px', 'py', 'pz', 'pyaw', 'ppitch', 'proll', 'lean', 'twist', 'roll', 'nod', 'turn', 'tilt', 'fxL', 'fzL', 'fpL', 'faL', 'fxR', 'fzR', 'fpR', 'faR', 'kL', 'uL', 'vL', 'kR', 'uR', 'vR'] as const;
/** Only `k` of that: the rest of it is standing at rest. */
const some = (h: Hold, k: number) => { for (const n of STANCE) h[n] = mix(REST[n], h[n], k); };

/**
 * Up off a knee, as it's really done: the weight goes forward over the front foot, that leg takes it, the other comes through from behind to stand beside it, and only then does the first step
 * back. (Straight up between the two of them you'd be left leaning back with a leg out before you.)
 */
export function rising(h: Hold, c: Clock) {
  if (!c.over) return;
  const p = clamp((h.py - 0.525) / 0.43), on = ramp(0.08, 0.66, p) * ramp(0, 0.3, c.over); h.fzR = mix(h.fzR, -0.07 * (1 - ramp(0.9, 1, p)), on); h.fpR *= 1 - on; h.fzL *= 1 - 0.8 * ramp(0.62, 0.95, p);
  h.pz -= 0.15 * on * swell(0.1, 0.55, 0.86, 1, p); h.lean += 0.12 * swell(0.3, 0.7, 0.8, 1, p);
}

// ---- What felling has in common, whatever it's done with

/** Where a tool is as it comes out from behind the hip, and where it hangs from the right hand: a point on the handle, the way its head lies, the way its edge looks. */
const HIP = [0.23, 0.92, 0.1, 0.12, -0.85, 0.3, 0.1, 0.33, 0.9], HANGS = [0.27, 0.9, -0.05, 0.05, -0.55, -0.83, 0, -0.83, 0.55];
/** The tool on its way out to the work or home from it. `heard`: it hung by your side while you listened to the trunk. */
function wield(h: Hold, x: Hands, c: Clock, kind: string, at: readonly number[], held: [number, number], heard = false) {
  const k = c.over ? 1 - ramp(0.05, 0.4, c.over) : heard ? ramp(0.55, 1, c.go) : ramp(0.45, 1, c.go), q = k < 1 ? between(c.over ? HANGS : heard ? between(HIP, HANGS, ramp(0.14, 0.4, c.go)) : HIP, at, k) as number[] : at;
  tool(h, x, kind, [q[0], q[1], q[2]], [q[3], q[4], q[5]], [q[6], q[7], q[8]], held);
}
/** The left hand on the butt of it as well, `k` of the way there (or, on leaving, still there); short of that it's in the air. */
function second(h: Hold, x: Hands, c: Clock, k: number) {
  const l = Math.hypot(h.tu, h.tv, h.tw), at = [h.tx - h.tu / l * 0.045, h.ty - h.tv / l * 0.045, h.tz - h.tw / l * 0.045];
  hand(h, 'L', c.over ? between([-0.21, 0.85, -0.1], at, k) : [at[0], at[1], at[2]], [h.tu, h.tv, h.tw], c.over ? ramp(0, 0.7, k) : k, 0.3 * (1 - k)); x.held[0] = k < 1 ? NaN : 0.045;
}
/**
 * It's going: you straighten up with your weight back on your heels, your eyes on the crown and then following it down (it's on the ground 1.3 s after the last blow; plants.ts),
 * `side` round to the left.
 */
function watch(h: Hold, c: Clock, side: number) {
  if (!c.over) return;
  const up = swell(0.08, 0.3, 0.44, 0.76, c.over), after = swell(0.14, 0.5, 0.86, 1, c.over); some(h, 1 - ramp(0.06, 0.52, c.over));
  const ease = swell(0.34, 0.62, 0.86, 1, c.over); h.px += 0.035 * ease; h.proll -= 0.05 * ease; h.roll += 0.045 * ease; h.pyaw += 0.08 * ease; h.fzL -= 0.07 * ease; h.kL += 0.08 * ease; // then on one leg, the other eased
  h.nod = mix(h.nod, -0.46, up) + 0.07 * after; h.turn += side * after; h.twist += side * 0.3 * after; h.lean -= 0.045 * up;
}
/**
 * A dead tree is sounded before it's touched: two knocks to hear how rotten it is, and a long look up for what might come down on your head. `at`: where on the trunk the left fist
 * raps, and then takes hold of it, till it goes where the act has it already (none: it's done with the axe). All over by the time you're down at the work.
 */
const KNOCKS = [0.28, 0.44];
function sound(h: Hold, c: Clock, at?: readonly [number, number, number]) {
  if (c.over || c.go >= 1) return;
  const g = c.go, up = swell(0.4, 0.54, 0.7, 0.92, g), near = swell(0, 0.22, 0.6, 0.9, g), rap = KNOCKS.reduce((s, k) => s + bump(k, 0.035, g), 0);
  h.lean += 0.14 * near + 0.02 * rap; h.nod = mix(h.nod, -0.62, up) + 0.1 * near; h.turn += 0.16 * near + 0.13 * Math.sin((g - 0.4) * 11) * up; h.tilt += 0.1 * swell(0.2, 0.32, 0.46, 0.56, g); h.twist -= 0.12 * near;
  if (!at) return;
  const held = ramp(0.47, 0.56, g), off = 0.13 * (1 - ramp(0.16, KNOCKS[0], g) + swell(KNOCKS[0], 0.35, 0.36, KNOCKS[1], g)), on = ramp(0.6, 0.95, g);
  hand(h, 'L', between([at[0] - 0.08 * held, at[1] + 0.03 * held, at[2] + off - 0.035 * held], [h.lx, h.ly, h.lz], on), between(between([0.3, 0.95, -0.1], [0.1, 1, 0.15], held), [h.lu, h.lv, h.lw], on), ramp(0.03, 0.2, g), mix(0.5 * held, h.hL, on), mix(0.15, h.wL, on));
}
const RAPS = KNOCKS.map((at) => ({ at, what: 'strike' as const, k: 0.35, say: 'knock' }));

/**
 * One blow: `rows` are places on the way from the wood, up behind the shoulder and down again, each a moment, a point on the handle, the way the head lies, the way the edge looks and
 * how far up the handle the right hand is; `hit` is where it bites, and `on` where it would be a moment after if nothing stopped it: it's going its fastest as it lands.
 */
const blow = (land: number, hit: number[], rows: number[][], on: number[]) => { const all = [[0, ...hit], ...rows, [land, ...hit], [land + 0.03, ...on]]; return (u: number) => (u >= land ? hit : path(u, all)); };
/** The handle rings in your hands for a moment as it bites. */
const ring = (u: number, land: number) => (u > land ? 0.035 * Math.exp((land - u) * 26) * Math.sin((u - land) * 150) : 0);
/** Blows go by turns from above and from the side, so that a chip comes out between the two: how much of this one is from the side, 0..1 (as the last one was, till it's out of the wood). */
const aside = (c: Clock) => mix(c.n ? (c.n - 1) % 2 : 0, c.n % 2, ramp(0.12, 0.4, c.u));

// ---- The axe

const LAND = 0.72;
const STEEP = blow(LAND, [0.044, 0.94, -0.56, -0.1, -0.16, -0.98, -0.7, -0.7, 0.17, -0.09], [
  [0.06, 0.05, 0.985, -0.545, -0.08, -0.21, -0.97, -0.7, -0.7, 0.17, -0.09], [0.14, 0.09, 0.99, -0.49, 0.02, -0.08, -1, -0.65, -0.75, 0, -0.1], [0.26, 0.21, 1.03, -0.41, 0.55, 0.1, -0.8, -0.4, -0.88, -0.2, -0.22],
  [0.42, 0.38, 1.12, -0.2, 0.8, 0.25, 0.5, -0.1, -0.85, -0.45, -0.34], [0.55, 0.33, 1.5, -0.05, 0.45, 0.45, 0.8, -0.3, 0.6, -0.8, -0.28], [0.63, 0.14, 1.64, -0.17, 0.2, 0.62, 0.72, -0.4, 0.2, -0.85, -0.18], [0.68, 0.07, 1.36, -0.45, 0.08, 0.9, -0.5, -0.5, -0.45, -0.75, -0.11],
], [0.03, 0.68, -0.6, -0.2, -0.75, -0.7, -0.6, -0.6, 0.6, -0.09]);
const LEVEL = blow(LAND, [0.09, 0.77, -0.545, -0.09, 0, -1, -0.98, -0.12, 0.1, -0.09], [
  [0.06, 0.11, 0.785, -0.53, -0.02, 0.01, -1, -0.98, -0.12, 0.1, -0.09], [0.14, 0.14, 0.85, -0.48, 0.12, 0, -1, -0.95, -0.25, 0, -0.1], [0.26, 0.25, 0.96, -0.4, 0.6, 0.05, -0.78, -0.65, -0.6, -0.4, -0.22],
  [0.42, 0.42, 1.06, -0.2, 0.85, 0.2, 0.45, -0.3, -0.5, -0.75, -0.34], [0.55, 0.41, 1.29, -0.07, 0.6, 0.35, 0.72, -0.5, 0.3, -0.8, -0.28], [0.63, 0.25, 1.3, -0.2, 0.62, 0.5, 0.5, -0.5, 0.1, -0.85, -0.18], [0.68, 0.15, 1.06, -0.43, 0.72, 0.42, -0.5, -0.65, -0.2, -0.7, -0.11],
], [0.02, 0.64, -0.56, -0.7, -0.2, -0.65, -0.65, -0.1, 0.75, -0.09]);
/** Where in the recording a stroke of ours is: he stands and looks at what he's done, and ours hurries that. */
const chopped = (u: number) => path(u, [[0, 0.98], [0.2, 1.17], [LAND, 1.638], [0.8, 1.72], [1, 1.98]])[0];
/** Before the first blow the edge is only laid against the bark, to see how far off you are. */
const LAID = STEEP(0).map((v, i) => v + (i === 0 || i === 2 ? 0.05 : 0));
/** The axe turned about, the back of its head to the trunk, breast high: drawn off a hand's breadth, and let fall against it. */
const OFF = [0.09, 1.17, -0.5, 0.2, 0.12, -0.97, 0.9, 0.35, 0.25, -0.12], TAP = [0, 1.19, -0.53, -0.09, 0.12, -0.99, 0.93, 0.35, 0, -0.12];
const POLL = [[0.17, ...HIP, 0], [0.3, 0.12, 1.1, -0.42, 0.25, -0.1, -0.95, 0.85, -0.45, 0.25, -0.1], [0.36, ...OFF], [0.44, ...TAP], [0.51, ...OFF], [0.58, ...TAP], [0.66, 0.03, 1.15, -0.5, 0, 0.05, -1, 0.9, 0.2, 0.05, -0.12], [0.82, 0.07, 1.07, -0.5, 0, -0.02, -1, 0.35, -0.94, 0, -0.1], [1, ...LAID]];

const axe = (snag: boolean): Act => ({
  into: snag ? 1100 : 460, beat: snag ? 1040 : 1180, out: 1700, least: 2, most: snag ? 2 : 4, spot: [-0.12, 0.74, -1.12], toward: [-0.95, -0.3], flies: 'wood',
  start: snag ? [{ at: 0.18, what: 'grab', k: 0.4 }, { at: 0.44, what: 'strike', k: 0.35, say: 'peg' }, { at: 0.58, what: 'strike', k: 0.3, say: 'peg' }, { at: 0.85, what: 'shift', k: 0.4 }] : [{ at: 0.45, what: 'grab', k: 0.4 }, { at: 0.8, what: 'shift', k: 0.4 }],
  beats: [{ at: 0.08, what: 'free', k: 0.6 }, { at: 0.3, what: 'shift', k: 0.3 }, { at: LAND - 0.1, what: 'swing' }, { at: LAND, what: 'strike' }],
  end: [{ at: 0.06, what: 'free', k: 0.4 }, { at: 0.35, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, k = aside(c), bite = bump(LAND + 0.03, 0.03, u);
    play(h, 'chop', chopped(u), BODY);
    // The left foot nearer the tree, the right one back and turned out, its heel coming up as the hips go through. Lower down for a blow from the side.
    Object.assign(h, { fxL: -0.17, fzL: -0.16, fxR: 0.2, fzR: 0.22, faL: 0.06, faR: 0.55, kL: 0.2, kR: 0.22, fpL: 0, fpR: Math.max(0, h.pyaw) * 1.6 });
    h.pz -= 0.04; h.py -= 0.03 + bite * 0.018 + 0.05 * k; h.lean += 0.17 * k + bite * 0.02; h.twist *= 1.15; h.pyaw -= 0.06; h.nod = mix(h.nod + 0.14, 0.54, 0.6) - bite * 0.05; h.turn = mix(h.turn, 0.2, 0.7); // your eyes never leave the cut
    // The hands go round by the right hip and up behind the shoulder, the right one sliding up to the head to lift it and down again as it falls; the head hangs back, and whips over last.
    let P = between(STEEP(u), LEVEL(u), k) as number[]; const high = bump(0.56, 0.12, u); P[1] += 0.03 * c.vary(1) * high + 0.012 * c.vary(3) * (1 - high); P[0] += 0.03 * c.vary(2) * high; P[4] += ring(u, LAND);
    if (!c.n && !c.over) { const s = 0.05 * (1 - ramp(0.1, 0.3, u)); P[0] += s; P[2] += s; }
    if (snag && !c.over && c.go < 1) {
      P = path(c.go, POLL); some(h, mix(0.35, 1, ramp(0.72, 1, c.go))); sound(h, c); tool(h, x, 'axe', [P[0], P[1], P[2]], [P[3], P[4], P[5]], [P[6], P[7], P[8]], [NaN, P[9]]); second(h, x, c, ramp(0.2, 0.34, c.go)); return;
    }
    wield(h, x, c, 'axe', P, [NaN, P[9] * (c.over ? 1 - ramp(0.08, 0.36, c.over) : 1)]); second(h, x, c, c.over ? 1 - ramp(0.1, 0.42, c.over) : ramp(0.5, 0.85, c.go));
    watch(h, c, 0.24);
  },
});

// ---- The hatchet

const BITES = 0.66;
const DOWN_ON = blow(BITES, [0.04, 0.8, -0.56, -0.25, -0.35, -0.9, -0.72, -0.62, 0.3], [
  [0.1, 0.09, 0.86, -0.5, -0.12, -0.15, -0.98, -0.62, -0.75, 0.1], [0.26, 0.26, 1.08, -0.38, 0.2, 0.5, -0.84, -0.2, -0.85, -0.5], [0.44, 0.35, 1.3, -0.16, 0.25, 0.8, 0.55, -0.2, 0.5, -0.84], [0.53, 0.31, 1.31, -0.25, 0.2, 0.85, 0.48, -0.3, 0.35, -0.88], [0.6, 0.18, 1.08, -0.47, 0.02, 0.9, -0.43, -0.55, -0.3, -0.78],
], [-0.02, 0.62, -0.58, -0.35, -0.8, -0.5, -0.6, -0.5, 0.6]);
const ACROSS = blow(BITES, [0.09, 0.67, -0.55, -0.35, -0.05, -0.93, -0.93, 0.1, 0.35], [
  [0.1, 0.15, 0.73, -0.5, -0.1, 0, -1, -0.97, 0, 0.1], [0.26, 0.32, 0.9, -0.4, 0.45, 0.25, -0.85, -0.8, -0.3, -0.5], [0.44, 0.45, 1.09, -0.2, 0.65, 0.55, 0.5, -0.5, 0, -0.85], [0.53, 0.4, 1.06, -0.29, 0.75, 0.5, 0.4, -0.45, 0, -0.88], [0.6, 0.25, 0.85, -0.47, 0.7, 0.25, -0.65, -0.7, -0.1, -0.7],
], [0, 0.56, -0.55, -0.85, -0.2, -0.5, -0.5, 0, 0.85]);
/** A lighter thing altogether: bent close in with the left hand on your thigh to hold your back up, quick blows from the elbow and shoulder. After the last a shove sends the tree over. */
const hatchet = (snag: boolean): Act => ({
  into: snag ? 1150 : 480, beat: 700, out: 1700, least: snag ? 2 : 3, most: snag ? 3 : 4, spot: [-0.1, 0.64, -0.8], toward: [-0.95, -0.3], flies: 'wood',
  start: snag ? [{ at: 0.18, what: 'grab', k: 0.35 }, ...RAPS, { at: 0.8, what: 'shift', k: 0.4 }] : [{ at: 0.48, what: 'grab', k: 0.35 }, { at: 0.75, what: 'shift', k: 0.4 }],
  beats: [{ at: 0.05, what: 'free', k: 0.4 }, { at: BITES - 0.13, what: 'swing', k: 0.6 }, { at: BITES, what: 'strike', k: 0.8 }], end: [{ at: 0.35, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, k = aside(c), wind = path(u, [[0, 0], [0.12, 0.05], [0.44, 1], [0.53, 0.85], [BITES, -0.2], [0.8, -0.08], [1, 0]])[0] * (1 + 0.12 * c.vary(4)), bite = bump(BITES + 0.03, 0.05, u);
    Object.assign(h, { py: 0.82 + 0.03 * wind - 0.03 * k - 0.012 * bite, px: -0.02 + 0.045 * wind, pz: 0.05 + 0.03 * wind, fxL: -0.2, fzL: -0.26, faL: 0.12, fxR: 0.2, fzR: 0.2, faR: 0.5, kL: 0.3, kR: 0.32, fpR: 0.12 * clamp(0.3 - wind) });
    h.lean = 0.85 - 0.18 * wind + 0.05 * k + 0.03 * bite; h.ppitch = 0.06; h.twist = 0.04 - 0.4 * wind; h.pyaw = -0.05 - 0.1 * wind; h.roll = 0.05 - 0.05 * wind; h.nod = 0.37 - 0.04 * bite; h.turn = 0.12 + 0.24 * Math.max(0, wind);
    if (snag && !c.over) some(h, ramp(0.5, 0.92, c.go));
    const P = between(DOWN_ON(u), ACROSS(u), k) as number[], high = bump(0.46, 0.12, u); P[1] += 0.035 * c.vary(1) * high + 0.01 * c.vary(3) * (1 - high); P[0] += 0.03 * c.vary(2) * high; P[4] += ring(u, BITES);
    if (!c.n && !c.over) { const s = 0.045 * (1 - ramp(0.08, 0.26, u)); P[0] += s; P[2] += s * 0.6; }
    wield(h, x, c, 'hatchet', P, [NaN, 0], snag);
    // The free hand: on the thigh, over the knee; the last blow in, up to the trunk with it, and it goes with the tree as far as the arm does.
    const shove = c.n === c.of - 1 ? ramp(0.72, 1, u) : 0, gone = ramp(0.14, 0.4, c.over), at = between([-0.175, 0.62, -0.25], [-0.19, 1.24, -0.68 - 0.06 * ramp(0, 0.16, c.over)], shove);
    hand(h, 'L', gone ? between(at, [-0.21, 0.85, -0.1], gone) : at, between([0.9, 0.1, -0.4], [1, 0.25, 0], shove), c.over ? 1 - ramp(0.2, 0.46, c.over) : snag ? 1 : ramp(0.2, 0.9, c.go), 0.55 + 0.3 * shove * (1 - gone), 0.2);
    watch(h, c, 0.2); h.lean += 0.06 * shove * (1 - gone); h.nod -= 0.3 * shove * (1 - ramp(0, 0.2, c.over));
    if (snag) sound(h, c, [-0.2, 1.33, -0.695]);
  },
});

// ---- The saw

const LOW = 0.48, WAY = [-0.35, 0, -0.937], IN = [-0.937, 0, 0.35]; // how high the cut is, along the blade, and into the wood
/** Down on the right knee beside it, the left hand on the trunk over the cut; long level strokes from the shoulder, the whole back in them, and the blade a little deeper with each. */
const saw = (snag: boolean): Act => ({
  into: snag ? 1350 : 700, beat: snag ? 800 : 880, out: 1800, least: 2, most: snag ? 2 : 4, spot: [0.05, LOW, -0.82], toward: [-0.937, 0.35], low: 'knee', flies: 'wood',
  start: snag ? [{ at: 0.15, what: 'grab', k: 0.3 }, ...RAPS, { at: 0.72, what: 'shift', k: 0.6 }, { at: 0.95, what: 'place', k: 0.4, say: 'scrape' }] : [{ at: 0.32, what: 'grab', k: 0.3 }, { at: 0.6, what: 'shift', k: 0.6 }, { at: 0.92, what: 'place', k: 0.4, say: 'scrape' }],
  beats: [{ at: 0.03, what: 'pull' }, { at: 0.52, what: 'push' }], end: [{ at: 0.03, what: 'free', k: 0.4, say: 'sawpull' }, { at: 0.2, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const a = c.u * Math.PI * 2, s = -Math.cos(a - 0.3 * Math.sin(a)), deep = 0.012 + 0.075 * (c.n + c.u) / c.of, long = 0.165 * (c.n ? 1 : mix(0.65, 1, ramp(0.3, 0.9, c.u))) * (1 + 0.06 * c.vary(1)); // s: -1 home, 1 drawn out; the first stroke's short, to start it
    const go = snag ? clamp((c.go - 0.5) / 0.5) : c.go, w = c.over ? 1 - ramp(0.04, 0.3, c.over) : ramp(0.6, 1, go), S = s * w;
    down(h, 'knee', c.over ? 1 - clamp((c.over - 0.08) / 0.5) : go, { lean: 0.58, nod: 0.42 });
    h.pz += S * 0.025 - 0.035 * w; h.px -= S * 0.012; h.pyaw -= S * 0.07; h.twist = mix(h.twist, -0.04, w) - S * 0.2; h.lean -= S * 0.07; h.roll = -S * 0.03; h.turn += 0.1 * w; h.nod += 0.03 * S; h.kL += S * 0.03;
    const far = 0.35 + s * long, out = c.over ? 0.1 * ramp(0, 0.14, c.over) : 0, P = [0.05, LOW, -0.82].map((v, i) => v - WAY[i] * far + IN[i] * (deep - 0.0745 - out)); // how much of the blade is this side of the cut, and how deep it is in it
    P[1] += 0.004 * Math.sin(a); wield(h, x, c, 'saw', [...P, WAY[0], 0.012 * s, WAY[2], IN[0], -0.03, IN[2]], [NaN, 0], snag);
    // Done, that hand drops to the knee and pushes you up off it.
    const gone = ramp(0.03, 0.15, c.over), knee = ramp(0.1, 0.4, c.over); hand(h, 'L', between([-0.19, 0.89, -0.66], [-0.17, 0.67 + 0.14 * knee, -0.3 + 0.12 * knee], gone), between([0.25, 1, 0.1], [0.8, 0.15, -0.6], gone), c.over ? 1 - ramp(0.24, 0.5, c.over) : snag ? 1 : ramp(0.45, 0.95, go), 0.5, 0.25 * gone);
    rising(h, c); watch(h, c, 0.12);
    if (snag) sound(h, c, [-0.1, 1.36, -0.63]); // the hand slides down the trunk as you go down beside it
  },
});

export const acts = { 'fell-axe': axe(false), 'fell-hatchet': hatchet(false), 'fell-saw': saw(false), 'snag-axe': axe(true), 'snag-hatchet': hatchet(true), 'snag-saw': saw(true) } satisfies Record<string, Act>;
export function pick({ id, tool, has }: Job): string | null {
  return id === 'fell' || id === 'snag' ? `${id}-${tool ?? ['axe', 'saw', 'hatchet'].find(has) ?? 'axe'}` : null;
}
