/**
 * Keeping the eye out of what you've built. A shelter that came between the eye and you used to be worn away on screen like a tree
 * (kit.ts, `cut`), and a cabin wall or a tarp makes a poor ghost. So near your own shelters the eye moves instead: it lifts till it
 * sees you over the roof, or comes in close behind you, and left alone it swings round to a side where the view is open. The
 * shelters themselves are drawn whole (`Build.home`). Trees, and the small things about camp, still give way as before.
 *
 * Nothing here draws anything: it's sums on shapes, so it can be tried without a screen (../tests/eye.check.ts).
 */
import type { Structure } from '../../src/sim/state';
import { recipe } from '../../src/sim/data';
import { QUINZHEE_HEAP } from '../../src/sim/balance';
import { buildStage } from '../../src/game/struct-look';

/** Each shelter's body behind its doorstep: half its width, how far back it starts and ends (metres). */
export const BODY: Record<string, { half: number; near: number; far: number }> = {
  leanto: { half: 1.4, near: 0.2, far: 2.3 }, debris: { half: 1.15, near: 0.5, far: 3.3 }, aframe: { half: 1.6, near: 0.6, far: 4.1 },
  quinzhee: { half: 1.9, near: 0.7, far: 4.3 }, cabin: { half: 2.3, near: 0.8, far: 5.0 },
};

/**
 * A cabin's chimney, in its own metres (across, and z minus toward the back): on the side its hearth is on as you stand in there (room.ts), and tall
 * enough to stand clear of the ridge and the snow on it (#278). `half`: half its width and depth; `top`: its mouth.
 */
export const CHIMNEY = { x: -1.35, z: -4.62, half: [0.5, 0.46], top: 5.1 } as const;

/** How many rows of logs a cabin's side walls and its two ends have, by tenths of the work: each go at it puts up what was laid in it. By the eighth its walls are up; its gables, roof and chimney come in the last three (`shelter` in camp.ts). */
export const CABIN_ROWS: readonly (readonly [sides: number, ends: number])[] = [[1, 1], [2, 2], [3, 2], [3, 3], [4, 4], [5, 4], [6, 6], [8, 8], [8, 8], [8, 8]];
/** How big a heap of snow is against the finished shelter, by quarters of its heaping; and once it's all heaped, while it settles and you hollow it. */
export const HEAPED: readonly number[] = [0.45, 0.6, 0.75, 0.88, 1];
/** How far along something you're building is, in steps you can see: tenths of a cabin, those quarters of a snow shelter's heap, and for the rest the 2D game's three stages. */
export function stepOf(st: Structure): number {
  if (st.type === 'cabin') return Math.max(0, Math.min(9, Math.floor(10 * st.progress / recipe('cabin').minutes + 1e-6)));
  return st.type === 'quinzhee' ? Math.max(0, Math.min(4, Math.floor(4 * st.progress / QUINZHEE_HEAP + 1e-6))) : buildStage(st);
}

/**
 * Where there's no standing in each, now that its walls don't fade: half as wide as that is, from where to where back from the
 * doorstep, and how round at its corners (metres). The doorstep itself is always free.
 */
type Foot = readonly [half: number, near: number, far: number, round: number];
const FOOT: Record<string, Foot> = {
  leanto: [1.5, 0.6, 2.3, 0.2], debris: [1.1, 0.45, 3.3, 0.5], aframe: [1.5, 0.45, 4.3, 0.3], quinzhee: [1.85, 0.5, 4.5, 1.8], cabin: [2.5, 0.6, 5.2, 0.12],
};
/**
 * And under a cabin's eaves, for someone on ground higher than its floor (it's built level, into the hillside): up the hill from it the
 * eaves are at their waist, so they keep a shoulder's width clear of the roof's edge. From `LOW` above its floor to `HIGH`, where the
 * roof's edge is underfoot.
 */
const EAVES: Foot = [3.2, 0, 5.8, 0.12], LOW = 0.05, HIGH = 2.3;

/** Whether a place is in a shelter, or within `e` metres of it: across it (`a`), back along it from its doorstep (`b`) and up from its ground (`h`). */
type Shape = (a: number, b: number, h: number, e: number) => boolean;
/**
 * A shelter as the eye meets it. `x`, `z`: its doorstep, `y`: the ground it's built on, `dx`, `dz`: the way its body runs back.
 * `reach`: none of it is further than this from its doorstep.
 */
export interface Hull { /** The shelter's own, where it's one of yours. */ id?: number; type: string; x: number; y: number; z: number; dx: number; dz: number; solid: Shape; reach: number; foot: Foot; eaves?: Foot }

/** Room kept between the eye and a wall, so nothing of it is nearer than the nearest thing the eye can draw. */
const PAD = 0.32;

/**
 * A shelter's shape, in its own metres (see `shelter` in camp.ts, which draws it). `stage` 3 is finished; before that it's as much as
 * has been built: a cabin's walls so far, a snow heap part grown, boughs or a tarp part on. Bare poles are nothing to the eye.
 * `shut`: a cabin's door is shut across its doorway, not standing ajar. `step`: how far along it is (`stepOf`), where that says more than its stage.
 */
function shape(type: string, stage: number, shut = false, step?: number): Shape | null {
  const B = BODY[type]; if (!B) return null;
  const w = B.half, done = stage === 3, on = done ? 1 : stage * 0.4, long = B.far - B.near;
  if (type === 'cabin') {
    // Log walls; and over them a roof that overhangs all round, out to the tips of its boughs, with a winter's snow on it (roofsnow.ts); the
    // chimney; and the door, where it stands ajar (shut, it lies against the wall). Under the eaves is open air.
    const out = w + 0.7, rows = step === undefined ? null : CABIN_ROWS[step], roofed = done || (step ?? 0) > 7, wall = roofed ? 2.2 : rows ? Math.max(rows[0], rows[1] + 0.4) * 0.25 : [0.8, 1.3, 2.0][stage] ?? 0.8, tall = done ? CHIMNEY.top : step === 9 ? 3.5 : 1.9, END = 0.36, hinge = [-0.5, B.near - 0.19], swing = [-0.582, -0.813];
    return (a, b, h, e) => {
      const x = Math.abs(a);
      if (h < wall + e) {
        if (x < w + 0.14 + e && b > B.near - 0.14 - e && b < B.far + 0.14 + e) return true;
        // The ends of its logs, standing out past each corner both ways.
        if (Math.abs(x - w) < 0.14 + e && b > B.near - END - e && b < B.far + END + e) return true;
        if (x < w + END + e && (Math.abs(b - B.near) < 0.14 + e || Math.abs(b - B.far) < 0.14 + e)) return true;
      }
      if (!roofed) return false;
      if (Math.abs(a - CHIMNEY.x) < CHIMNEY.half[0] + e && Math.abs(b + CHIMNEY.z) < CHIMNEY.half[1] + e && h < tall + 0.1 + e) return true;
      if (done && !shut && h < 1.9 + e) { const pa = a - hinge[0], pb = b - hinge[1], along = pa * swing[0] + pb * swing[1]; if (along > -e && along < 0.98 + e && Math.abs(pa * swing[1] - pb * swing[0]) < 0.07 + e) return true; }
      return x < out + e && b > B.near - 0.6 - e && b < B.far + 0.6 + e && h > 1.9 - e && h < 2.55 + 1.6 * Math.max(0, 1 - x / out) + e;
    };
  }
  if (type === 'quinzhee') {
    // A heap of snow from the first shovelful, with the way in dug out of its front once it's done.
    const k = done ? 1 : step === undefined ? 0.45 + stage * 0.22 : HEAPED[step], mid = (B.near + B.far) / 2;
    return (a, b, h, e) => { const u = a / (w * 1.16 * k + e), v = (b - mid) / (long * 0.58 * k + (done ? 0.3 : 0) + e), r = u * u + v * v; return r < 1 && h < 1.95 * k * Math.sqrt(1 - r) + e; };
  }
  if (!on) return null;
  // Two slopes of boughs leant together, laid from the ground up.
  if (type === 'aframe') return (a, b, h, e) => b > B.near - 0.45 - e && b < B.far + 0.3 + e && h < Math.min(3.0 * (1 - Math.abs(a) / (w + 0.3)), done ? 9 : 2.35 * on + 0.3) + e * 1.6;
  // A long low heap over a ridge pole, lower and narrower toward its foot, covered from the door back.
  if (type === 'debris') return (a, b, h, e) => { const t = (b - B.near) / long, half = w * (1.2 - 0.38 * t) + e; return b > B.near - 0.25 - e && t < Math.min(1, on + 0.12) + (0.2 + e) / long && Math.abs(a) < half && h < (1.6 - 0.83 * Math.min(1, Math.max(0, t))) * Math.sqrt(1 - (a / half) ** 2) + e; };
  // The lean-to: a sheet from its ridge pole down to the ground behind, open in front and at the sides. Only the sheet is in the way.
  if (type === 'leanto') return (a, b, h, e) => { const v = (b - B.near - 0.1) / (long - 0.25); return Math.abs(a) < w + 0.2 + e && b > B.near - 0.1 && v < on + e / (long - 0.25) && Math.abs(h - 1.84 * (1 - v)) < 0.05 + e; };
  return null;
}

/**
 * The hull of a shelter standing at (x, y, z) with its body running (dx, dz) from there, or null while there's nothing of it but poles.
 * `shut`: its door is (a cabin's). `step`: how far along one is that you're still building.
 */
export function hullOf(type: string, stage: number, x: number, y: number, z: number, dx: number, dz: number, shut = false, step?: number): Hull | null {
  const solid = shape(type, stage, shut, step), B = BODY[type];
  return solid && { type, x, y, z, dx, dz, solid, reach: Math.hypot(B.half + 0.8, B.far + 0.9), foot: FOOT[type], eaves: type === 'cabin' && (stage === 3 || (step ?? 0) > 7) ? EAVES : undefined };
}

/**
 * A shelter's wall as someone at (x, z) comes to it, standing `up` above its own ground: a ring with the curve of the wall where
 * they're nearest it, since rings are what a walker's way bends round (World3D's `avoid`). In among its walls, it's a ring that puts
 * them out by the nearest side.
 */
export function wallBy(c: Hull, x: number, z: number, up = 0): { x: number; z: number; r: number } {
  let [half, near, far, round] = c.foot; const qx = x - c.x, qz = z - c.z, a = -qx * c.dz + qz * c.dx, b = qx * c.dx + qz * c.dz;
  if (c.eaves) { const k = Math.max(0, Math.min(1, (up - LOW) / 0.15, (HIGH - up) / 0.3)); half += (c.eaves[0] - half) * k; near += (c.eaves[1] - near) * k; far += (c.eaves[2] - far) * k; round += (c.eaves[3] - round) * k; }
  const w = half - round, b0 = near + round, b1 = far - round;
  let na = Math.min(w, Math.max(-w, a)), nb = Math.min(b1, Math.max(b0, b)), r = round;
  if (na === a && nb === b) {
    const side = w - Math.abs(a), front = b - b0, back = b1 - b, m = Math.min(side, front, back);
    if (m === side) na -= a < 0 ? -1 : 1; else nb += m === front ? 1 : -1; // a metre further in, straight across from the way out
    r = 1 + m + round;
  }
  return { x: c.x + c.dx * nb - c.dz * na, z: c.z + c.dz * nb + c.dx * na, r };
}

/**
 * Where a job at a shelter is done: the nearest of its wall, come at from in front for its doorway, a cabin's front beside the door, a lean-to's open side or a snow heap, and from
 * along the side you're nearer for one that's two slopes. `by`: the corner you go round to get there.
 */
export function workAt(c: Hull, x: number, z: number, door: boolean): { x: number; z: number; r: number; from: { x: number; z: number }; by: { x: number; z: number } | null } {
  const [half, near, far] = c.foot, across = -(x - c.x) * c.dz + (z - c.z) * c.dx, side = across < 0 ? -1 : 1, slope = !door && (c.type === 'aframe' || c.type === 'debris'), a = door || c.type === 'quinzhee' ? 0 : slope ? side * (half + 1) : c.type === 'cabin' ? side * 1.45 : clamp1(across, 0.8), b = slope ? near + (far - near) * 0.42 : -0.6;
  const at = (p: number, q: number) => ({ x: c.x + c.dx * q - c.dz * p, z: c.z + c.dz * q + c.dx * p }), from = at(a, b), along = (x - c.x) * c.dx + (z - c.z) * c.dz;
  return { ...wallBy(c, from.x, from.z), from, by: slope && along < near && Math.abs(across) < half + 0.4 ? at(side * (half + 0.75), near - 0.25) : null };
}
const clamp1 = (v: number, m: number) => Math.min(m, Math.max(-m, v));

type V = readonly [number, number, number];
const STEP = 0.12;
/** No shelters at all: the eye goes where it likes. */
export const NONE: readonly Hull[] = [];
const inside = (c: Hull, p: V, e: number) => { const qx = p[0] - c.x, qz = p[2] - c.z; return c.solid(-qx * c.dz + qz * c.dx, qx * c.dx + qz * c.dz, p[1] - c.y, e); };
/** Those an eye within `far` of `p` could meet. */
export function about(hulls: readonly Hull[], p: V, far: number): readonly Hull[] {
  let out: Hull[] | null = null;
  for (const c of hulls) if (Math.hypot(c.x - p[0], c.z - p[2]) < far + c.reach) (out ??= []).push(c);
  return out ?? NONE;
}

/** Whether a place is in any of them, or within `e` of one. */
const among = (hulls: readonly Hull[], x: number, y: number, z: number, e: number) => {
  for (const c of hulls) { const qx = x - c.x, qz = z - c.z; if (c.solid(-qx * c.dz + qz * c.dx, qx * c.dx + qz * c.dz, y - c.y, e)) return true; }
  return false;
};
/** Your head may be a little way into one (the eaves, where the ground rises beside a cabin): the eye comes out the near side of it, and no further than this. */
const POKE = 0.5;
/** The room the eye keeps, as it can: all of it, or half where there isn't that much (you're hard by a wall yourself). */
const ROOM = [PAD, PAD / 2];
/** Its line of sight is this much thicker than a line, so that feeling along it a step at a time can't pass through a tarp. */
const SLIM = 0.06;
/**
 * How far the eye can stand off from `p` the way `d` points (a unit), up to `dist`: as far as it has a straight sight of `p`, and
 * then back from there till it has room about it. It's the eye that needs the room and not its line of sight, which may run along
 * a wall or past the edge of a roof; asking room all the way had the eye shut in whenever you stood beside the eaves.
 * Without `room`, only how far the sight is clear: for whether the rest of you can be seen from there.
 */
export function clearTo(hulls: readonly Hull[], p: V, d: V, dist: number, room = true): number {
  if (!hulls.length) return dist;
  const at = (t: number, e: number) => among(hulls, p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t, e);
  let t = 0;
  if (at(0, SLIM)) { do t += STEP; while (t <= POKE && at(t, SLIM)); if (t > POKE) return 0; }
  let far = dist;
  for (let u = t; u < dist;) {
    const v = Math.min(u + STEP, dist); // as far as where it would stand, and that place too
    if (at(v, SLIM)) { let lo = u, hi = v; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (at(m, SLIM)) hi = m; else lo = m; } far = lo; break; }
    u = v;
  }
  if (!room) return far;
  for (const e of ROOM) {
    if (!at(far, e)) return far;
    for (let hi = far; hi > t;) {
      let lo = Math.max(t, hi - STEP);
      if (!at(lo, e)) { for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (at(m, e)) hi = m; else lo = m; } return lo; }
      hi = lo;
    }
  }
  return Math.max(0, far - 0.15); // no room anywhere along it: just short of the thing
}

const way = (yaw: number, pitch: number): V => { const cp = Math.cos(pitch); return [-Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp]; };
/** `p` is your head, and the eye should see the rest of you too: your sides, this far down from it and this far out each way. */
const CHEST = 0.7, HALF = 0.14;
/** How far back the sight of both your sides is clear, up to `far`, from the eye that looks the way `d` points from `yaw`. */
function sides(hulls: readonly Hull[], p: V, yaw: number, d: V, far: number): number {
  const ox = Math.cos(yaw) * HALF, oz = Math.sin(yaw) * HALF;
  for (let s = -1; s <= 1 && far > 0; s += 2) far = clearTo(hulls, [p[0] + s * ox, p[1] - CHEST, p[2] + s * oz], d, far, false);
  return far;
}
/**
 * How far back the eye can stand, looking at `p` from `yaw` (0 north, clockwise) and `pitch` down, with you in plain view.
 * `sight`: never mind room for the eye, only how far back all of you can be seen from.
 */
export function standOff(hulls: readonly Hull[], p: V, yaw: number, pitch: number, dist: number, sight = false): number {
  if (!hulls.length) return dist;
  const d = way(yaw, pitch), far = clearTo(hulls, p, d, dist, !sight), all = sides(hulls, p, yaw, d, far);
  // Nearer in to see your sides, it wants its room again there.
  return all < far && !sight ? clearTo(hulls, p, d, all) : all;
}
/** A radian of lift costs as much as this many metres of standing closer; and closer than `CLOSE` costs more again, so the eye would sooner look down on you than sit on your shoulder. */
const LIFT = 4, CLOSE = 2.2;
/** As steep as the eye looks down (World3D lets you tip it this far yourself). */
export const TOP = 1.25;

/**
 * Where the eye would best be, looking at `p` from `yaw` and `pitch`, `dist` back: lifted as little as shows you whole, or nearer,
 * whichever changes the view least. `poor`: it had to give up a lot, and another side would be better.
 */
export function clearView(hulls: readonly Hull[], p: V, yaw: number, pitch: number, dist: number): { pitch: number; dist: number; poor: boolean } {
  const d0 = standOff(hulls, p, yaw, pitch, dist);
  if (d0 >= dist) return { pitch, dist, poor: false };
  const cost = (q: number, d: number) => (q - pitch) * LIFT + (dist - d) + Math.max(0, Math.min(CLOSE, dist) - d) * 1.5;
  let best = { pitch, dist: d0 }, least = cost(pitch, d0);
  for (let q = pitch + 0.05; q <= Math.max(TOP, pitch) + 1e-6 && (q - pitch) * LIFT < least; q += 0.05) { const d = standOff(hulls, p, yaw, q, dist), k = cost(q, d); if (k < least - 1e-6) { least = k; best = { pitch: q, dist: d }; } }
  // Hanging low over a roof it sees more roof than anything.
  const d = way(yaw, best.pitch), eye: V = [p[0] + d[0] * best.dist, p[1] + d[1] * best.dist, p[2] + d[2] * best.dist];
  return { ...best, poor: best.pitch - pitch > 0.3 || best.dist < Math.min(dist, Math.max(CLOSE, dist * 0.6)) || hulls.some((c) => inside(c, eye, 1.5)) };
}

/**
 * How far round the eye should go for a better view of you (0: no side is better): to the nearest side with nothing in the way, right
 * before left, or only the way `side` says (1 or -1). With no side quite open, to the one where it can stand furthest back, if that's a good deal further than here.
 */
export function openSide(hulls: readonly Hull[], p: V, yaw: number, pitch: number, dist: number, side = 0): number {
  const now = standOff(hulls, p, yaw, pitch, dist); if (now >= dist) return 0;
  let best = 0, most = now + 1;
  for (let i = 1; i <= 12; i++) for (const s of side ? [side] : [1, -1]) {
    const off = s * i * Math.PI / 12, d = standOff(hulls, p, yaw + off, pitch, dist);
    if (d >= dist) return off;
    if (d > most) { most = d; best = off; }
  }
  return best;
}
