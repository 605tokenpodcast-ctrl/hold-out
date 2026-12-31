import type { Game } from '../../src/sim/game';
import { roomHeat, warmth, type Heat } from '../../src/game/room-look';
import type { Here } from './beds';
import { grit, made, RATE, shoot, strip, struck, type Wave } from './grains';
import { clamp, ease } from './kit';
import { hearthAt, move, spot, type Spot } from './space';

/**
 * A cabin's logs as they warm and as the cold takes them again (`heatHold`, room-look.ts). Wood moves a hair with every degree, and lets go of its neighbour with a tick. A fire lit in a
 * cold cabin has the logs by the hearth ticking, dry and small, most while there's furthest to go; once they're as warm as the room they're still, and a cabin that stays as it is says
 * nothing. As the hearth dies on a night of deep cold they shrink, and now and then a wall cracks, sharper and seldom.
 *
 * All that's kept is how warm the logs are. They follow the room, half the way in half an hour, however the clock gets there: after a night's sleep they're simply where they'd be,
 * and there's nothing saved up to be heard all at once.
 */
/** How far the room is over the air outside with a fire going, and how much of it the hours before dawn take, °F. */
const FIRE = 40, DAWN = 9;
/** How long the logs take to go two thirds of the way after the room, in minutes of the game's clock. */
const LAG = 45;
export const roomNow = (heat: Heat, air: number) => air + FIRE * warmth(heat) - DAWN * (heat.bite ?? 0) * (heat.burning ? 0.4 : 1);
export class Logs {
  private wood = NaN; private minute = 0; private id = -1;
  /** The logs of cabin `id` at this minute, in a room this warm, °F. Gives how much further they have to go, °F: over 0 they're warming, under it cooling. The first time a cabin is seen its logs are as warm as it is. */
  step(id: number, minute: number, room: number): number {
    const past = minute - this.minute; if (id !== this.id || past < 0 || Number.isNaN(this.wood)) this.wood = room; else this.wood += (room - this.wood) * (1 - Math.exp(-past / LAG));
    this.id = id; this.minute = minute; return room - this.wood;
  }
  forget() { this.wood = NaN; this.id = -1; }
}
/** How many ticks and how many cracks a second, for that. Warming is heard in any weather; cooling only when it's bitter out. */
export const stirs = (toGo: number, air: number): { ticks: number; cracks: number } => ({ ticks: 0.24 * clamp((toGo - 3) / 26) ** 0.8, cracks: 0.045 * clamp((-toGo - 1.5) / 6) * ease(14, -12, air) });

const TICKS = 10, TICK = 0.11, CRACKS = 7, CRACK = 0.34;
/** What comes back off the logs across the room: a few dull answers. */
function answered(d: Wave, r: () => number, much: number) { const was = d.slice(); let v = 0; for (let i = 0; i < was.length; i++) was[i] = v += 0.45 * (was[i] - v); for (let k = 0; k < 7; k++) { const late = Math.round(RATE * (0.006 + 0.05 * r())), a = much * (r() < 0.5 ? -1 : 1) * (1 - k / 9); for (let i = late; i < d.length; i++) d[i] += a * was[i - late]; } }
/** A dry fibre letting go: hard and small, with no more body than a fingernail on a board. */
const ticks = () => strip(TICKS, TICK, 321, (d, r) => {
  const hit = (at: number, much: number) => { const hz = 1150 + 1500 * r(); grit(d, r, at, 0.0007 + 0.0006 * r(), 1.2 * much, 0.2); struck(d, at, hz, 0.0045, 0.8 * much); struck(d, at, hz * 1.63, 0.0028, 0.5 * much); struck(d, at, hz * 0.42, 0.007, 0.5 * much); };
  hit(0.002, 1); if (r() < 0.4) hit(0.012 + 0.03 * r(), 0.35 + 0.3 * r()); answered(d, r, 0.1);
});
/** A log checking in the cold: one sharp report, the wall behind it, and gone. */
const cracks = () => strip(CRACKS, CRACK, 1321, (d, r) => {
  const hz = 620 + 380 * r(); grit(d, r, 0.002, 0.0011, 2.1); grit(d, r, 0.003, 0.008, 0.75, 0.45); struck(d, 0.002, hz, 0.012, 0.75); struck(d, 0.002, hz * 1.71, 0.008, 0.6); struck(d, 0.002, hz * 2.9, 0.005, 0.45); struck(d, 0.003, 165 + 70 * r(), 0.03, 0.42);
  if (r() < 0.45) { const at = 0.02 + 0.05 * r(); grit(d, r, at, 0.001, 0.8); struck(d, at, hz * 1.3, 0.007, 0.35); } answered(d, r, 0.16);
});

/** The two of them, by name. */
export const WAVES = { 'log-ticks': ticks, 'log-cracks': cracks };
/** The most each comes to: both under the crackle of the hearth, and well under a groan of the roof. */
export const TIMBER = { tick: 0.11, crack: 0.15 };
const logs = new Logs(); let at: Spot | null = null, since = 0, was = 0, last: AudioBufferSourceNode | null = null;
const forth = (a: number, b: number) => a + Math.random() * (b - a);
/** Each time the sound looks round it, `past` seconds after the last: at the most one thing at a time. */
export function settle(ctx: AudioContext, g: Game, h: Here, amb: AudioNode, claim: (ms: number) => boolean, past: number): 'tick' | 'crack' | null {
  const st = h.inside && h.roof === 'cabin' ? g.shelterHere() : null, t = ctx.currentTime; if (!st) { since = 0; last?.stop(); last = null; return null; }
  const mins = g.s.minute - was, { ticks: a, cracks: b } = stirs(logs.step(st.id, g.s.minute, roomNow(roomHeat(g, st), g.air)), g.air); was = g.s.minute;
  // Just in, or just up from a sleep or a long job: hear the room first.
  if (!since || mins > 20 || mins < 0) since = t + forth(3, 6);
  if (t < since || Math.random() > 1 - Math.exp(-past * (a + b)) || !claim(500)) return null;
  const crack = Math.random() * (a + b) < b, hearth = crack ? null : hearthAt(), turn = forth(0, 6.28), from = hearth ?? { x: g.s.x, y: g.s.y }, off = crack || !hearth ? 2.6 : 0.9, where = { x: from.x + off * Math.cos(turn), y: from.y + off * Math.sin(turn) };
  if (!at || at.node.context !== ctx) at = spot(amb, where, 1); else move(at, where);
  const when = t + forth(0.25, 1.3); since = when + 0.7;
  if (crack) last = shoot(ctx, made(ctx, 'log-cracks', cracks), at.node, when, TIMBER.crack * forth(0.45, 1), forth(0.86, 1.12), CRACK * Math.floor(Math.random() * CRACKS), CRACK);
  // Now and then a few together, each softer and duller than the last: a joint easing.
  else for (let i = 0, late = 0, many = Math.random() < 0.22 ? 3 + Math.floor(Math.random() * 3) : 1, k = forth(0.45, 1), rate = many > 1 ? forth(0.55, 0.75) : forth(0.85, 1.2); i < many; i++, late += forth(0.05, 0.16) * (1 + i * 0.3), k *= 0.72, rate *= 0.95) last = shoot(ctx, made(ctx, 'log-ticks', ticks), at.node, when + late, TIMBER.tick * k, rate, TICK * Math.floor(Math.random() * TICKS), TICK);
  return crack ? 'crack' : 'tick';
}
/** The run is over: the next cabin is another. */
export const settled = () => { logs.forget(); since = 0; last = null; };
