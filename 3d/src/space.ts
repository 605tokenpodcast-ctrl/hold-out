import { sound } from '../../src/ui/sound';
import { placeAt } from '../../src/ui/ambience';
import { clamp, rand } from './kit';
import type { Inside } from './recordings';
import { cam } from './view3d';

/**
 * Where a sound is, to your ears. The shared code places a sound by the map: east is right, whichever way you look. Here you can turn
 * round, so it's placed by the way the eye looks and moves across as you turn; one behind you, or far off, is duller; and what's loud
 * rings back: off the trees, across the lake, or off the cabin's walls. Only what's heard: the rules never know of it.
 */
type At = { x: number; y: number };
const s = sound as unknown as Inside & { px: number; py: number; indoors: boolean; lastPlace: { pan: number; gain: number }; firePan: StereoPannerNode | null; master: GainNode; ambWorld: AudioNode; prefs: { amb: number; fx: number } };

/** How far to one side a sound goes at the most: never into one ear alone. */
export const PAN = 0.85;
/** A sound `dx` tiles east and `dy` south of you, when you look `yaw` (0 north, clockwise): how far to the right (-1..1), how much of it is behind you (0..1), and how much of its top the way to you leaves, Hz. */
export function aim(dx: number, dy: number, yaw: number): { pan: number; back: number; hz: number } {
  const c = Math.cos(yaw), n = Math.sin(yaw), right = dx * c + dy * n, ahead = dx * n - dy * c, d = Math.hypot(dx, dy), l = Math.max(d, 3);
  const back = clamp(-ahead / l);
  return { pan: clamp(right / l * 1.05, -1, 1) * PAN, back, hz: 20000 / (1 + (d / 17) ** 1.3) * (1 - 0.5 * back) };
}
/** What being behind you leaves of a sound's loudness. */
const behind = (back: number) => 1 - 0.16 * back;

// ---------- What answers ----------

export type Echo = 'woods' | 'room';
/** What comes back off the trees round you (`woods`) or a small cabin's log walls (`room`), for the left ear and the right: a few plain answers, then a wash that dies away, its top first. */
export function answer(kind: Echo, rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const woods = kind === 'woods', secs = woods ? 1.3 : 0.34, n = Math.round(rate * secs), r = rand(woods ? 311 : 312);
  return [0, 1].map(() => {
    const d = new Float32Array(n), first = woods ? 0.018 : 0.0025;
    for (let i = 0; i < (woods ? 70 : 34); i++) { const t = first + (woods ? 0.42 : 0.07) * r() ** 1.6, at = Math.floor(t * rate); if (at < n) d[at] += (r() < 0.5 ? -1 : 1) * (0.35 + 0.65 * r()) * Math.exp(-t / (woods ? 0.16 : 0.035)); }
    // The wash: noise through a low filter that closes as it goes.
    let low = 0, low2 = 0; const from = first * rate, fall = woods ? 0.21 : 0.055, thick = woods ? 0.11 : 0.2;
    for (let i = 0; i < n; i++) {
      const t = i / rate, hz = (woods ? 3800 : 5200) * Math.exp(-t / (woods ? 0.5 : 0.18)) + 350, k = 1 - Math.exp(-2 * Math.PI * hz / rate);
      const v = d[i] + (i > from ? (r() * 2 - 1) * thick * Math.min(1, (i - from) / (from * 3)) * Math.exp(-t / fall) : 0);
      low += k * (v - low); low2 += k * (low - low2); d[i] = low2;
    }
    const out = Math.round(rate * 0.03); for (let i = 0; i < out; i++) d[n - 1 - i] *= i / out;
    return d;
  }) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
}

/** Where you stand, for what answers: how much forest there is about you (0..1), how much open water or ice you look out on, how deep the snow lies (it swallows sound), and how hard it blows. */
export interface Ground { trees: number; lake: number; snow: number; wind: number; room: number }
/** How loud each answers: the woods, the far shore, the cabin's walls. */
export function answers(g: Ground): { woods: number; shore: number; room: number } {
  if (g.room > 0) return { woods: 0, shore: 0, room: 0.2 * g.room };
  const still = 1 - 0.55 * clamp(g.wind);
  return { woods: (0.16 + 0.24 * g.trees) * (1 - 0.45 * g.snow) * still, shore: 0.34 * g.lake * (1 - 0.2 * g.snow) * still, room: 0 };
}

// ---------- The ears ----------

/** You, as the ears have it: where you are (tiles), which way the eye looks, and where the fire you hear burns (from you, tiles: in a room by its own floor). */
const you = { x: 0, y: 0, yaw: 0, floor: 0, known: false, fire: null as { dx: number; dy: number; floor: boolean } | null };
interface Placed { at: At; out: GainNode; gain: number; pan: StereoPannerNode | null; dull: BiquadFilterNode; until: number; /** On its way, tiles a second since `since`. */ go?: { x: number; y: number; since: number; from: At } }
const placed: Placed[] = [];
let wired: { ctx: AudioContext; fire: { pan: StereoPannerNode | null; dull: BiquadFilterNode }; far: GainNode | null; woods: GainNode; shore: GainNode; room: GainNode | null; roomIn: GainNode | null } | null = null;
/** How long a sound that's been placed is moved about for as you turn, s: as long as the longest call. */
const FOLLOW = 11;

const at = (dx: number, dy: number) => aim(dx, dy, you.known ? you.yaw : 0);
function turnTo(p: Placed, t: number) {
  if (p.go) { const d = t - p.go.since; p.at.x = p.go.from.x + p.go.x * d; p.at.y = p.go.from.y + p.go.y * d; }
  const a = at(p.at.x - you.x, p.at.y - you.y);
  p.pan?.pan.setTargetAtTime(a.pan, t, 0.05); p.dull.frequency.setTargetAtTime(a.hz, t, 0.05); p.out.gain.setTargetAtTime(p.gain * behind(a.back), t, 0.05);
}
/** Where you are and which way you look: each frame. `hearth`: in a room, how far its fire is from you by the room's own floor (metres). */
export function ears(x: number, y: number, hearth: { x: number; z: number } | null = null) {
  const moved = Math.abs(x - you.x) + Math.abs(y - you.y) > 0.02, yaw = cam.yaw + cam.room, turned = Math.abs(yaw - you.yaw) > 0.006;
  you.floor = cam.yaw; you.known = true;
  if (hearth) you.fire = { dx: hearth.x, dy: hearth.z, floor: true }; else if (you.fire?.floor) you.fire = null;
  if (!wired || wired.ctx.state !== 'running') { you.x = x; you.y = y; you.yaw = yaw; return; }
  const t = wired.ctx.currentTime;
  for (let i = placed.length - 1; i >= 0; i--) if (placed[i].until < t) placed.splice(i, 1);
  if (hearth) fireTo(t);
  if (!moved && !turned) { for (const p of placed) if (p.go) turnTo(p, t); return; }
  you.x = x; you.y = y; you.yaw = yaw;
  for (const p of placed) turnTo(p, t);
  fireTo(t);
}
let fireWas = { pan: 9, hz: 0 };
function fireTo(t: number) {
  const f = you.fire, w = wired; if (!f || !w) return;
  const a = aim(f.dx, f.dy, f.floor ? you.floor : you.yaw), l = Math.hypot(f.dx, f.dy);
  // Right by it, it's all round you; and a fire you've turned your back on still has some of its edge.
  const pan = a.pan * clamp(l / (f.floor ? 1.2 : 1.6)), hz = f.floor ? 20000 * (1 - 0.35 * a.back) : a.hz; if (Math.abs(pan - fireWas.pan) + Math.abs(hz - fireWas.hz) / 20000 < 0.01) return;
  fireWas = { pan, hz }; w.fire.pan?.pan.setTargetAtTime(pan, t, 0.06); w.fire.dull.frequency.setTargetAtTime(hz, t, 0.06);
}
/** A sound put somewhere goes on being there as you turn. What it's put through leads to `to`. */
export function put(p: At, gain: number, to: AudioNode, secs = FOLLOW): GainNode {
  const ctx = s.ctx!, out = ctx.createGain(), dull = ctx.createBiquadFilter(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null, a = at(p.x - me().x, p.y - me().y);
  dull.type = 'lowpass'; dull.Q.value = 0.4; dull.frequency.value = a.hz; out.gain.value = gain * behind(a.back); out.connect(dull);
  if (pan) { pan.pan.value = a.pan; dull.connect(pan).connect(to); } else dull.connect(to);
  placed.push({ at: { x: p.x, y: p.y }, out, gain, pan, dull, until: ctx.currentTime + secs }); if (placed.length > 48) placed.splice(placed.findIndex((q) => q.until < Infinity), 1);
  return out;
}
/** A place that sounds go on coming from (the lake's edge, a creek), or that's on its way across the woods (`go`, tiles a second). */
export interface Spot { node: GainNode; p: Placed }
export function spot(to: AudioNode, at: At, gain: number, go?: At, secs = Infinity): Spot {
  const node = put(at, gain, to, secs), p = placed[placed.length - 1]; if (go) p.go = { ...go, since: s.ctx!.currentTime, from: { x: at.x, y: at.y } };
  return { node, p };
}
/** It's here now. */
export function move(sp: Spot, at: At) {
  if (!placed.includes(sp.p)) placed.push(sp.p);
  if (Math.hypot(at.x - sp.p.at.x, at.y - sp.p.at.y) > 0.05) { sp.p.at.x = at.x; sp.p.at.y = at.y; turnTo(sp.p, s.ctx!.currentTime); }
}
const me = () => (you.known ? you : { x: s.px, y: s.py });

/** How far off you a place is, tiles. */
export const offYou = (p: At) => Math.hypot(p.x - me().x, p.y - me().y);

/** Send some of `from` out to be answered: `k` 0..1, 1 for an axe or a shout. Nothing in a room: its walls answer everything. */
export function ring(from: AudioNode, k: number, bus: 'fx' | 'amb' = 'fx') {
  if (!wired?.far || k <= 0) return;
  const g = wired.ctx.createGain(); g.gain.value = k * s.prefs[bus]; from.connect(g).connect(wired.far);
}
/** How much of a sound `d` tiles off comes to you by way of the trees. */
export const roundabout = (d: number) => 0.2 + 0.6 * d / (d + 14);

let indoors = false;
/** What answers here: a few times a minute is enough. */
export function standing(g: Ground) {
  if (!wired) return;
  const t = wired.ctx.currentTime, a = answers(g); wired.woods.gain.setTargetAtTime(a.woods, t, 0.5); wired.shore.gain.setTargetAtTime(a.shore, t, 0.8);
  if (!wired.room || !wired.roomIn) return;
  wired.room.gain.setTargetAtTime(a.room, t, 0.15);
  if (a.room > 0 !== indoors) { indoors = a.room > 0; if (indoors) s.fx.connect(wired.roomIn); else s.fx.disconnect(wired.roomIn); }
}
/** Where on the map the fire of the room you're in would lie, for what else is heard near it. Null out of doors. */
export function hearthAt(): At | null { const f = you.fire, c = Math.cos(cam.room), n = Math.sin(cam.room); return f?.floor ? { x: you.x + f.dx * c - f.dy * n, y: you.y + f.dx * n + f.dy * c } : null; }
/** The fire you hear, from the shared sound's own look round (tiles from you), or none. */
export function fireAt(f: { dx: number; dy: number } | null) { if (you.fire?.floor) return; you.fire = f && { ...f, floor: false }; if (wired && f) fireTo(wired.ctx.currentTime); }

function wire(ctx: AudioContext) {
  // Everything together never clips: only the loudest moments are held, and the rest comes through as it was.
  if (ctx.createDynamicsCompressor) {
    const hold = ctx.createDynamicsCompressor(), back = ctx.createGain(); hold.threshold.value = -9; hold.knee.value = 9; hold.ratio.value = 8; hold.attack.value = 0.002; hold.release.value = 0.16;
    back.gain.value = 0.72; // the browser turns everything up by 1.38 with these; this puts it back
    s.master.disconnect(); s.master.connect(hold).connect(back).connect(ctx.destination);
  }
  // The fire's own panner stays in the middle; ours, after it, follows the eye.
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null, dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.Q.value = 0.4; dull.frequency.value = 20000;
  if (s.firePan) { s.firePan.disconnect(); s.firePan.connect(dull); s.firePan = null; } else { const f = ctx.createGain(); f.connect(dull); s.fireOut = f; }
  if (pan) dull.connect(pan).connect(s.fx); else dull.connect(s.fx);
  const woods = ctx.createGain(), shore = ctx.createGain(); woods.gain.value = 0.2; shore.gain.value = 0;
  let far: GainNode | null = null, room: GainNode | null = null, roomIn: GainNode | null = null;
  if (ctx.createConvolver) {
    const hall = (kind: Echo, out: GainNode) => { const c = ctx.createConvolver(), d = answer(kind, ctx.sampleRate), b = ctx.createBuffer(2, d[0].length, ctx.sampleRate); b.copyToChannel(d[0], 0); b.copyToChannel(d[1], 1); c.buffer = b; c.connect(out).connect(s.master); return c; };
    far = ctx.createGain(); far.connect(hall('woods', woods));
    // The far shore: one or two late, low answers, from this side and that.
    for (const [late, hz, side, much] of [[0.62, 1500, -0.55, 0.5], [0.97, 950, 0.6, 0.36], [1.44, 700, -0.2, 0.2]] as const) {
      const d = ctx.createDelay(2), f = ctx.createBiquadFilter(), g = ctx.createGain(); d.delayTime.value = late; f.type = 'lowpass'; f.frequency.value = hz; g.gain.value = much; far.connect(d).connect(f).connect(g);
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = side; g.connect(p).connect(shore); } else g.connect(shore);
    }
    shore.connect(s.master);
    room = ctx.createGain(); room.gain.value = 0; roomIn = ctx.createGain(); roomIn.connect(hall('room', room));
  }
  wired = { ctx, fire: { pan, dull }, far, woods, shore, room, roomIn };
}

let done = false;
/** Give the shared sound your ears. Called once, before useFireNoises and useRecordings: they play into the fire it puts in place. */
export function useSpace() {
  if (done) return;
  done = true;
  const init = s.init.bind(s);
  s.init = () => { const had = s.ctx; init(); if (!had && s.ctx) wire(s.ctx); };
  s.place = (p, reach = 12, level = 1, bus = 'fx') => {
    const ctx = s.ctx!, to = bus === 'amb' ? s.ambWorld : s.fxWorld; let gain = level * (s.indoors ? 0.6 : 1);
    if (!p) { const g = ctx.createGain(); s.lastPlace = { pan: 0, gain }; g.gain.value = gain; g.connect(to); if (!s.indoors) ring(g, 0.5, bus); return g; }
    const m = me(), dx = p.x - m.x, dy = p.y - m.y; gain *= placeAt(dx, dy, reach).gain;
    s.lastPlace = { pan: at(dx, dy).pan, gain };
    const out = put(p, gain, to); if (!s.indoors) ring(out, roundabout(Math.hypot(dx, dy)), bus);
    return out;
  };
}
/** For tests: where the last few sounds have been put. */
export const whereabouts = () => placed.map((p) => ({ at: p.at, pan: p.pan?.pan.value ?? 0 }));
