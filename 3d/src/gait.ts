/**
 * How real people walk and run: motion capture of a walk at 1.5 m/s and a run at 3.5 (art/gait.py, gait.json), each a
 * stride long and the same on both sides, blended and stretched to the speed you're going. people.ts puts it on the figure.
 */
import file from './art/gait.json';
import { clamp, mix } from './kit';

type Gait = typeof file.walk;
const { walk: WALK, run: RUN } = file;

const cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
/** A curve that comes round again, at 0..1 of the way through a stride. */
export function round(a: number[], p: number): number {
  const n = a.length, x = (((p % 1) + 1) % 1) * n, i = Math.floor(x) % n;
  return cubic(a[(i + n - 1) % n], a[i], a[(i + 1) % n], a[(i + 2) % n], x - Math.floor(x));
}
/** A curve from one end to the other, at 0..1 along it. */
export function along(a: number[], q: number): number {
  const n = a.length - 1, x = clamp(q) * n, i = Math.min(n - 1, Math.floor(x));
  return cubic(a[i ? i - 1 : 0], a[i], a[i + 1], a[Math.min(n, i + 2)], x - i);
}

const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
/** Steps a second at a speed: a stroll at 1.3 m/s, a brisk walk by 2, and a run from there on. Under a `load` (#293: 1 is bent double) they're shorter, and so more of them for the ground they cover. */
export const cadence = (v: number, load = 0) => (v < 2.2 ? 1.2 + 0.48 * v : 2.256 + (v - 2.2) * 0.24) * (1 + 0.17 * load);
/** How much of a run it is: people break into one at about 2 m/s, and later with a weight on them. */
export const running = (v: number, load = 0) => smooth((v - 1.7 - 0.6 * load) / 1);
/** Hip to ankle, metres (figure.json). */
const LEG = 0.826;

export interface Step { z: number; y: number; heel: number; down: boolean }
/**
 * Where a foot is in its step (`p` 0..1 from landing to landing) at speed v, stepping `pace` times as often as a fresh walker
 * (#158: worn out, the steps come slower and the feet hardly clear the ground): ahead (-z) or behind, its height, heel up.
 */
export function footAt(p: number, v: number, lift = 0, pace = 1, load = 0): Step {
  const run = running(v, load), T = 2 / (cadence(v, load) * pace), way = v * T, reach = Math.min(way * mix(WALK.down, RUN.down, run), mix(0.82, 0.8 + 0.027 * Math.max(0, v - 3.5) + 0.2 * (1 - pace), run)), down = reach / Math.max(0.01, way), front = mix(0.38, 0.34, run) * reach;
  // A slow walk barely lifts its heels; a hard run nearly kicks itself.
  const easy = mix(clamp(0.45 + 0.38 * v, 0.5, 1.1), 1, run), land = mix(0.62 * easy, 0.9, run), off = mix(0.75 * easy, 1, run), heel = (k: 'heelDown' | 'heelUp', q: number) => { const h = mix(along(WALK[k], q), along(RUN[k], q), run); return h * (h < 0 ? land : off); };
  // Planted: it goes back exactly as fast as you go forward.
  if (p < down) return { z: -front + way * p, y: 0, heel: heel('heelDown', p / down), down: true };
  const q = (p - down) / (1 - down), far = clamp((way - reach) / mix(0.6, 1.75, run), 0.3, mix(1.12, 0.86, run)), high = mix(0.5 + 0.35 * v, 0.78 + 0.075 * v, run) * pace * pace * (1 - 0.28 * load);
  return {
    z: mix(reach - front, -front, q) + LEG * far * mix(along(WALK.swingZ, q), along(RUN.swingZ, q), run),
    y: Math.max(0, LEG * high * mix(along(WALK.swingY, q), along(RUN.swingY, q), run)) + (0.014 + lift * 0.16) * Math.sin(Math.PI * Math.pow(q, 0.8)), heel: heel('heelUp', q), down: false,
  };
}

/** How hard the body swings: harder the faster you walk or run; a pack holds the shoulders steadier than the runner's were. */
const stir = (v: number, run: number, pace: number) => mix(clamp(0.35 + 0.45 * v, 0.45, 1.25), clamp(0.72 + 0.08 * v, 0.9, 1.22), run) * mix(0.7, 1, pace);

/** From the ankle to the ball of the foot (down, forward), and how high the ankle stands (figure.json). */
const BALL = [0.07, 0.135], ANKLE = 0.1, HIP = 0.025;
/** How high the hips can be over a foot that bears you, `p` into its step: as far as the leg is long. */
export function reachAt(p: number, v: number, pace = 1, load = 0): number {
  const f = footAt(((p % 1) + 1) % 1, v, 0, pace, load);
  if (!f.down) return 2;
  const h = Math.max(0, f.heel), c = Math.cos(h), s = Math.sin(h), z = f.z - BALL[1] + BALL[1] * c - BALL[0] * s, y = ANKLE - BALL[0] + BALL[0] * c + BALL[1] * s;
  return y + Math.sqrt(Math.max(0.05, (LEG * 0.998) ** 2 - z * z)) + HIP + 0.03 * smooth((f.z / LEG - 0.35) / 0.3); // the boot bends, and the last of the push is off its tip
}
const NEAR = 7, SPAN = 0.055;
/** How high the hips ride at `p`: as recorded, but eased down in good time for each place where a leg would come up short, so there's no jolt as it does. */
export function hipsAt(p: number, v: number, pace = 1, load = 0): number {
  // A weight on the back keeps the knees bent and takes the spring out of it.
  const run = running(v, load), big = stir(v, run, pace) * mix(1, 0.62, run) * LEG * (1 - 0.35 * load), mean = 0.953 - mix(0.004, 0.05 + 0.001 * v, run) - 0.026 * load, want = (q: number) => mean + big * mix(round(WALK.hipY, q), round(RUN.hipY, q), run);
  const at = Array.from({ length: NEAR * 4 + 1 }, (_, i) => { const q = p + ((i - NEAR * 2) / NEAR) * SPAN; return Math.min(want(q), reachAt(q, v, pace, load), reachAt(q + 0.5, v, pace, load)); });
  let sum = 0, all = 0;
  for (let i = -NEAR; i <= NEAR; i++) { let low = 2; for (let j = -NEAR; j <= NEAR; j++) low = Math.min(low, at[i + j + NEAR * 2]); const w = 1 + Math.cos((i / (NEAR + 1)) * Math.PI); sum += low * w; all += w; }
  return sum / all;
}

/** What the rest of the body does at `p` (0 as the left foot lands), in metres and radians; the names are people.ts's. */
export function bodyAt(p: number, v: number, pace = 1, load = 0) {
  const run = running(v, load), at = (k: Exclude<keyof Gait, 'speed' | 'stride' | 'down'>, q = p) => mix(round(WALK[k], q), round(RUN[k], q), run);
  const big = stir(v, run, pace), lean = mix(0.035 + 0.02 * v, 0.17 + 0.012 * v, run), q = p + 0.5;
  const arm = (r: number) => ({ s: at('swing', r) * big - lean * 0.2, o: at('out', r) + 0.03, e: mix(0.12 + round(WALK.elbow, r) * 0.5 * big, round(RUN.elbow, r) * 0.86, run), i: at('turnIn', r) * 0.5 + 0.12 });
  return {
    px: at('hipX') * LEG * 0.9, py: hipsAt(p, v, pace, load), pyaw: at('hipYaw') * big, proll: at('hipRoll') * mix(0.65, 0.6, run), ppitch: -at('hipPitch') + mix(0, 0.03, run),
    lean: lean + (at('lean') - mix(0.04, 0.226, run)) * 0.8, twist: at('twist') * big * 1.15, roll: at('roll') * mix(0.35, 0.28, run), L: arm(p), R: arm(q),
  };
}
