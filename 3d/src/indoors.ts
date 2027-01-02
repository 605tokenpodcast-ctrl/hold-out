/**
 * Where things are done in a shelter, and from where you're seen doing them. Every room has its places: before the fire, by the lamp, on the bed, at the door, and a seat with
 * the fire's light on your hands; World3D walks you there. And while you're at it the eye goes round to a side the work shows from, and stays till you walk off or look about
 * yourself. Metres in the room's own floor plan: its middle is 0, the door is toward +z, and a yaw of 0 faces the back wall. Looks only: the rules have you in there, and no more.
 */
import type { Act } from './acts';
import { reach, type Stance, Way } from './approach';
import { clamp, mix } from './kit';
import { SETDOWN } from './people';

type V = [number, number, number];
export type Kind = 'debris' | 'aframe' | 'cabin';
/** `round`: which way round the fire you see to it from, and so where the pot stands by it (0: from the door's side). `along`: how the bed is turned. `seat`: for work in your lap; `floor`: for what's laid out before you or done standing. Both `[x, z, yaw]`. `lamp`: which way round the lamp you squat to it. */
export interface Plan { w: number; d: number; h: number; fire: V; round: number; bed: V; along: number; wood: V; food: V; tools: V; comfort: V; pan: V; sacks: V; seat: V; floor: V; lamp: number }
export const PLANS: Record<Kind, Plan> = {
  // In a cabin you sit against the back wall between the hearth and the lamp, turned a little to the fire.
  cabin: { w: 4.4, d: 4.0, h: 2.0, fire: [-1.35, 0, -1.2], round: 0, bed: [1.35, 0, -0.75], along: 0, wood: [-1.7, 0, 0.45], food: [0.1, 2.24, -1.5], tools: [2.05, 0, 0.9], comfort: [0.3, 0, 0.4], pan: [-1.93, 0, -0.62], sacks: [0.73, 0, -0.4], seat: [0.08, -1.2, Math.PI - 0.3], floor: [-0.05, -0.85, Math.PI - 0.12], lamp: -Math.PI / 2 },
  // In an A-frame there's nowhere to sit but the bed, and that lies by the fire: you see to it from there, with the way in beyond it. A debris hut is only to lie down and sit in: its fire's
  // before its mouth, and whatever's done there, or on your feet, has you out of it (`outOf`).
  aframe: { w: 3.2, d: 3.6, h: 2.3, fire: [0, 0, 0.55], round: Math.PI, bed: [0.1, 0, -1.0], along: Math.PI / 2, wood: [-0.98, 0, 0.8], food: [0, 1.46, -1.52], tools: [1.02, 0, 0.4], comfort: [0.72, 0, 1.0], pan: [-0.56, 0, 1.24], sacks: [1.27, 0, -1.3], seat: [0, -0.8, Math.PI], floor: [0, -0.62, Math.PI], lamp: Math.PI / 2 },
  debris: { w: 2.3, d: 3.0, h: 1.24, fire: [0, 0, 1.75], round: Math.PI, bed: [0.1, 0, -0.4], along: 0, wood: [-0.72, 0, 0.75], food: [-0.42, 0.68, 1.2], tools: [0.75, 0, 0.7], comfort: [0.82, 0, -0.25], pan: [-0.62, 0, 1.3], sacks: [-0.72, 0, -0.95], seat: [0.1, 0.02, Math.PI], floor: [0.1, 0.3, Math.PI], lamp: 0.24 },
};

/** Somewhere to do something: where you stand (or kneel, or sit), which way you face, and how much higher your feet are than what's under them. */
export interface Place extends Stance { lift?: number }
/** Before something, `away` metres from its middle, `round` it from the door's side. */
export const before = (x: number, z: number, round: number, away: number): Place => ({ x: x + Math.sin(round) * away, z: z + Math.cos(round) * away, yaw: round });

/** Whether a job has you out of that kind of shelter to do it, and in again after: a debris hut is too low to do anything in but sit and lie, and its fire is before it. `lights`: a light struck, or the like (deeds.ts). */
export const outOf = (kind: Kind, id: string, act: Act | null, lights: boolean) => kind === 'debris' && !['lamp', 'lamp-make', 'sleep'].includes(id) && (lights || !!act?.fire || id === 'putout' || id === 'upkeep' || id === 'curtain' || FLOOR.has(id) && !['sit', 'lie'].includes(act?.low ?? ''));
/** Work done kneeling or standing over what's on the floor, or in both hands. Whatever's done sitting down has the seat. */
const FLOOR = new Set(['patch', 'rawhide', 'flesh', 'toboggan', 'relash', 'sharpen', 'pound', 'salt', 'mcall', 'wash', 'pitch-dress', 'skin-small', 'paracord']);
/** How far along the bed's middle you stand to lie down on it, toward its foot: as long as you lie before and behind your own feet (acts/camp.ts). */
const DOWN_ON = 0.17;
/** Where a job is done in here, or null if it's done wherever you are. `act`: how it's shown (null: a light struck, or a chimney seen to). `lamp`: where that stands; `rack`: where wet things hang by the fire, and which way round it; `shut`: whether the door is; `wood`: whether it's wood you've on your shoulder. */
export function placeIn(kind: Kind, id: string, act: Act | null, lamp: V, rack: { x: number; z: number; turn: number } | null, way = reach(act?.spot ?? [0, 0, -1], act?.toward), shut = false, wood = true): Place | null {
  const P = PLANS[kind], [bx, , bz] = P.bed, back = P.along + Math.PI;
  switch (id) {
    case 'lamp': return { ...before(lamp[0], lamp[2], P.lamp, way.far), lift: kind === 'debris' ? -0.14 : 0 }; // (a hut's stands so low that you're right down to it)
    case 'sleep': return { x: bx - Math.sin(back) * DOWN_ON, z: bz - Math.cos(back) * DOWN_ON, yaw: back };
    // The fire's on your left hand, and they're swung away from it to your right. (In a hut the wall's at that side of them: you're on the other, and only hang them by.)
    case 'back': { if (!rack) break; const yaw = rack.turn + (kind === 'cabin' ? -1 : 1) * Math.PI / 2, [x, , z] = act?.spot ?? [0, 0, -0.5], c = Math.cos(yaw), s = Math.sin(yaw); return { x: rack.x - x * c - z * s, z: rack.z + x * s - z * c, yaw }; }
    // Pulled to from in here, and pushed open.
    case 'door': return { x: shut ? 0.26 : 0.46, z: P.d / 2 - (shut ? 0.46 : 0.4), yaw: Math.PI };
    case 'curtain': return { x: 0, z: P.d / 2 - (kind === 'aframe' ? 0.5 : 0.63), yaw: Math.PI };
    case 'upkeep': return kind === 'cabin' ? { x: 0.55 - P.w / 2, z: 1.2, yaw: Math.PI / 2 } : { x: 0.32, z: -0.2, yaw: -Math.PI / 2 };
    // Under the food on its line.
    case 'smoke': if (kind !== 'debris') return { x: P.food[0], z: P.food[2] + 0.9, yaw: 0 }; break;
    // The stack is by your left hand, and you've the room before you.
    case 'shoulder-wood': case 'unshoulder': if (kind === 'cabin' && (wood || id !== 'unshoulder')) return { x: P.wood[0] - 0.07, z: P.wood[2] + 0.43, yaw: -Math.PI / 2 }; break;
  }
  if (act?.low === 'sit') return { x: P.seat[0], z: P.seat[1], yaw: P.seat[2] };
  if (act?.fire || !act || id === 'putout') { const at = before(P.fire[0], P.fire[2], P.round, way.far); at.yaw -= way.round; return at; }
  return FLOOR.has(id) ? { x: P.floor[0], z: P.floor[1], yaw: P.floor[2] } : null;
}

/** From one way of facing to another, the short way round. */
export const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** The way to a place in here. Most of them you face the room from: you walk up to it as anybody does, looking where you're going, and turn about once you're there; and never glide there backwards. */
export class Walk extends Way {
  declare readonly ms: number; declare readonly walked: boolean; private pace = 0; private heads = 0; private span = 0;
  constructor(from: Stance, to: Stance) {
    super(from, to); const x = to.x - from.x, z = to.z - from.z; this.span = Math.hypot(x, z); this.heads = Math.atan2(-x, -z);
    if (!this.walked && this.span > 0.6) { this.walked = true; this.pace = clamp(this.span / 2 * 1000 + 160, 480, 1700); this.ms = this.pace + 240; }
  }
  override at(ms: number) {
    const g = this.pace; if (!g) return super.at(ms);
    const k = clamp(ms / g), s = mix(k, k * k * (3 - 2 * k), 0.7), { from, to } = this; return { x: mix(from.x, to.x, s), z: mix(from.z, to.z, s), v: k >= 1 ? 0 : this.span / g * 1000 * mix(1, 6 * k * (1 - k), 0.7), yaw: k < 0.93 ? this.heads : to.yaw };
  }
}
/** Somebody at something, as the eye has to know them: where and which way, how high the floor (or the bed) is there, what they're down on, whether their pack stands by them, and where they came to it from. */
export interface Subject { x: number; z: number; yaw: number; high: number; low: Act['low']; pack: boolean; from: { x: number; z: number } }
/**
 * What the eye looks from: in a cabin a place in the room, in a hut (seen from outside, with its near side left out) what it looks at and how far off. Then which way it looks
 * (0: at the back wall), how far down, and that distance (0 in a cabin).
 */
export type View = [x: number, y: number, z: number, yaw: number, down: number, far: number];
/** What to keep the eye from looking through: where it is over the floor, how big, and how much that matters. */
export interface Screen { x: number; z: number; r: number; k: number }

/**
 * The best place to see them from: a little before them or side on, not through their pack nor the flames, near enough for the hands to show, and no further round from the way you
 * were looking (`now`) than it need be. `clear`: whether the eye can stand somewhere (null: anywhere, it's a hut).
 */
export function viewOf(who: Subject, now: number, clear: ((x: number, z: number) => boolean) | null, screens: Screen[], tall: boolean, lid: (x: number, z: number) => number = () => 9): View {
  const { low } = who, lying = low === 'lie', up = lying ? 0.32 : low === 'sit' ? 0.42 : low === 'knees' || low === 'squat' ? 0.52 : low ? 0.62 : 1.02, on = lying ? -0.2 : low ? 0.24 : 0.12;
  const x = who.x - Math.sin(who.yaw) * on, y = who.high + up, z = who.z - Math.cos(who.yaw) * on, want = (lying ? 2.5 : low === 'sit' ? 1.8 : low ? 1.95 : 2.25) + (clear ? (tall ? 0.15 : 0) : 0.75), eyes = lying ? 1.6 : low ? 1.28 : 1.45;
  // Their pack's stood by their right side (people.ts, SETDOWN): it's not to be in front of their hands, nor of their head on the pillow.
  const [px, pz] = SETDOWN, cy = Math.cos(who.yaw), sy = Math.sin(who.yaw), all = who.pack ? [...screens, { x: who.x + px * cy + pz * sy, z: who.z - px * sy + pz * cy, r: 0.3, k: 1.1 }] : screens, tx = lying ? who.x + sy * 0.75 : x, tz = lying ? who.z + cy * 0.75 : z;
  const { from } = who, gx = who.x - from.x, gz = who.z - from.z, came = gx * gx + gz * gz;
  let best: View | null = null, least = Infinity;
  for (let i = 0; i < 32; i++) for (let d = 1.35; d < 3.5; d += 0.2) {
    const b = i / 32 * Math.PI * 2, ex = x + Math.sin(b) * d, ez = z + Math.cos(b) * d; if (clear && !clear(ex, ez)) continue;
    // How far round from their face it is.
    const off = Math.abs(turn(who.yaw + Math.PI, b)), yaw = Math.atan2(x - ex, ez - z);
    let cost = 1.1 * Math.max(0, (lying ? 1.15 : 0.45) - off) + 1.5 * Math.max(0, off - (lying ? 1.9 : 1.45)) + 0.5 * Math.abs(turn(now, yaw)) + 0.8 * Math.abs(d - want);
    if (clear && !clear(ex - Math.sin(who.yaw) * 0.4, ez - Math.cos(who.yaw) * 0.4)) cost += 0.6; // (with its cheek to the wall they're working at, that's most of what it sees)
    // They walk up to it past the eye, and not through it, nor out from behind it if there's another side to see it from.
    if (clear && came > 0.25) { const t = clamp(((ex - from.x) * gx + (ez - from.z) * gz) / came), by = Math.hypot(from.x + gx * t - ex, from.z + gz * t - ez); cost += Math.max(0, 1 - by / 0.6); if (Math.sin(yaw) * (from.x - ex) - Math.cos(yaw) * (from.z - ez) < 0) cost += 0.1; }
    for (const s of all) { const lx = tx - ex, lz = tz - ez, t = clamp(((s.x - ex) * lx + (s.z - ez) * lz) / (lx * lx + lz * lz), 0, 0.92), q = Math.hypot(ex + lx * t - s.x, ez + lz * t - s.z); if (q < s.r) cost += s.k * (1 - 0.5 * q / s.r); }
    if (cost < least) { least = cost; best = clear ? [ex, Math.min(eyes, lid(ex, ez)), ez, yaw, Math.atan2(Math.min(eyes, lid(ex, ez)) - y, d), 0] : [x, y, z, yaw, lying ? 0.78 : low ? 0.5 : 0.4, d]; }
  }
  return best ?? [x, y, z, now, 0.4, want];
}

/** They've got up again: the same view with their head in it, too. */
export function rise(V: View, who: Subject): View {
  const y = who.high + 0.86, far = Math.hypot(V[0] - who.x, V[2] - who.z); return V[5] ? [V[0], y, V[2], V[3], Math.min(V[4], 0.42), Math.max(V[5], 3.1)] : [V[0], Math.max(V[1], 1.4), V[2], V[3], Math.atan2(Math.max(V[1], 1.4) - y, far), 0];
}

/** The eye, on its way from one view to another. */
export class Eye {
  readonly at: View = [0, 0, 0, 0, 0, 0]; private from: View = [0, 0, 0, 0, 0, 0]; private t = 1; private secs = 0; private set = false;
  /** Whom it goes round, and that way in figures: from which side of them and how far off, how far round, and to how far off; and which way it looks at either end of it, from straight at them. */
  private who: { x: number; z: number } | null = null; private arc = { a: 0, d: 0, round: 0, to: 0, was: 0, will: 0 };
  get going() { return this.t < 1; }
  /** Its next way leads round somebody, on the side where there's room to pass (`clear`), and not over or through them. Call it before `leave`. */
  round(to: Readonly<View>, who: { x: number; z: number }, clear: (x: number, z: number) => boolean) {
    const [x, , z, yaw] = this.at, A = this.arc, a = Math.atan2(x - who.x, z - who.z), b = Math.atan2(to[0] - who.x, to[2] - who.z), d = Math.hypot(x - who.x, z - who.z), e = Math.hypot(to[0] - who.x, to[2] - who.z), at = turn(a, b), other = at - Math.sign(at) * Math.PI * 2;
    const blocked = (r: number) => { let n = 0; for (let i = 1; i < 8; i++) if (!clear(who.x + Math.sin(a + r * i / 8) * mix(d, e, i / 8), who.z + Math.cos(a + r * i / 8) * mix(d, e, i / 8))) n++; return n; };
    this.who = { x: who.x, z: who.z }; A.a = a; A.d = d; A.to = e; A.round = Math.abs(at) > 0.8 && blocked(at) > blocked(other) + 2 ? other : at; A.was = turn(-a, yaw); A.will = turn(-b, to[3]);
  }
  /** Leaves for a new view, in so many seconds (0: it's there at once), straight there or `round` somebody. */
  leave(secs: number, round = false) { if (!round) this.who = null; for (let i = 0; i < 6; i++) this.from[i] = this.at[i]; this.t = 0; this.secs = secs; }
  /** `led`: which way it looks is by your own hand, and never lags. */
  step(dt: number, to: Readonly<View>, led: boolean): View {
    this.t = !this.set || !dt || !this.secs ? 1 : Math.min(1, this.t + dt / this.secs); this.set = true; const k = this.t * this.t * (3 - 2 * this.t), W = this.who, A = this.arc;
    for (let i = 0; i < 6; i++) this.at[i] = k >= 1 || led && (i === 3 || i === 4) ? to[i] : i === 3 ? this.from[3] + turn(this.from[3], to[3]) * k : mix(this.from[i], to[i], k);
    if (W && k < 1 && !led) { const a = A.a + A.round * k, d = mix(A.d, A.to, k); this.at[0] = W.x + Math.sin(a) * d; this.at[2] = W.z + Math.cos(a) * d; this.at[3] = -a + A.was + turn(A.was, A.will) * k; } else this.who = null;
    return this.at;
  }
}

/** What lies about in the room and is also in your hands at some work: it isn't there while it's there. */
export const HELD: [thing: string, by: RegExp][] = [['pan', /-pan$|^pan-/], ['journal', /^camp-write$/], ['cards', /^camp-cards$/], ['harmonica', /^camp-harmonica$/], ['axe', /-axe$/], ['hatchet', /-hatchet$/], ['saw', /-saw$/]];
/** What's cooked in: the pan, a stick over the flames, or (null) the pot. */
export const cooksIn = (act: string): 'pan' | 'spit' | null => (/-pan$|^pan-/.test(act) ? 'pan' : /-spit$|-stick$/.test(act) ? 'spit' : null);
