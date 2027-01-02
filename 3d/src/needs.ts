/**
 * What the survivor needs, read off the survivor: how hungry, thirsty, worn out, low, cold and so on you are, each 0..1, and what that does to
 * the face, the skin and the stance (./art/needs.json, made with the model). Looks only; the numbers never show. ./people.ts wears it.
 */
import { GLARE_BLIND, GLARE_WARN } from '../../src/sim/balance';
import type { Game } from '../../src/sim/game';
import { shutIn } from '../../src/sim/mind';
import file from './art/needs.json';
import { clamp } from './kit';

export const NEEDS = ['cheer', 'hungry', 'thirsty', 'tired', 'low', 'fedup', 'cold', 'soaked', 'hurt', 'sick', 'blind'] as const;
export type Need = typeof NEEDS[number];
export interface Needs extends Record<Need, number> {
  /** How wasted you are, 0..1: the cheeks go with the weight, not with one missed meal. */
  wasted: number;
  /** An open cut, with a rag round it till it's seen to. */
  bandage: number;
}
export type Table = Record<string, Partial<Record<string, number>>>;
export const FACE = file.face as Table, SKIN = file.skin as Table, POSE = file.pose as unknown as Record<Need, Record<string, number>>;

/** What's read of a run: plain numbers, so tests don't need a Game. */
export interface State { stomach: number; slow: number; lost: number; hydration: number; fatigue: number; morale: number; core: number; wetness: number; cut: number; sprain: number; ill: number; blind: number; glare: number;
  /** Deep winter: how far gone you are from days shut in at camp (0..1). */
  shut?: number }
export function stateOf(g: Game): State {
  const v = g.s.survivor;
  return { stomach: v.stomach, slow: g.hungerSlow(), lost: g.lostPct(), hydration: v.hydration, fatigue: v.fatigue, morale: v.morale, core: v.core, wetness: v.wetness, cut: v.cut, sprain: v.sprainMin, ill: v.illnessMin, blind: g.s.snowBlindMin ?? 0, glare: g.s.glare ?? 0, shut: shutIn(g) };
}
/** `lift`: how much something has just cheered you, 0..1. Each one starts about when the game first speaks of it (src/game/flavour.ts), and is all there by its last word. */
/** How glad good spirits alone make a face. */
const QUIET = 0.45;
export function needsOf(s: State, lift = 0): Needs {
  const n: Needs = {
    cheer: 0,
    hungry: Math.max(0.6 * clamp((500 - s.stomach) / 500), clamp((s.slow - 1) / 0.25)),
    thirsty: clamp((46 - s.hydration) / 36),
    tired: clamp((s.fatigue - 58) / 34),
    low: clamp((36 - s.morale) / 24),
    // Moody before you're low: it comes as the spirits slip, and goes as they sink.
    // Days shut in at camp do it too, however well you eat: the heel drums, the head shakes at nothing.
    fedup: Math.max(clamp((54 - s.morale) / 14) * clamp((s.morale - 18) / 16), s.shut ? 0.2 + 0.8 * s.shut : 0),
    cold: clamp((97.6 - s.core) / 3),
    soaked: clamp((s.wetness - 25) / 40),
    hurt: s.cut >= 0 ? (s.cut > 1440 ? 1 : 0.7) : s.sprain > 0 ? 0.65 : 0,
    sick: s.ill > 0 ? 0.6 + 0.4 * clamp(s.ill / 1440) : 0,
    blind: s.blind > 0 ? 1 : 0.4 * clamp((s.glare - GLARE_WARN) / (GLARE_BLIND - GLARE_WARN)),
    wasted: clamp((s.lost - 0.04) / 0.18), bandage: s.cut >= 0 ? 1 : 0,
  };
  const worst = Math.max(...NEEDS.map((k) => n[k]));
  n.cheer = Math.max(lift * (1 - 0.6 * worst), QUIET * clamp((s.morale - 62) / 20) * clamp(1 - worst * 2));
  return n;
}

/** How much of each shape or stain in a table these needs call for, 0..1. `yawn` and `blink` come and go on top. */
export function mixed(table: Table, n: Needs, extra: { yawn?: number; blink?: number } = {}, out: Record<string, number> = {}): Record<string, number> {
  for (const [shape, by] of Object.entries(table)) {
    let k = 0;
    // Good spirits are a small smile with the lips together; the teeth show only as something has just cheered you.
    const grin = shape === 'jawOpen' || shape === 'grit' ? clamp((n.cheer - QUIET) / (1 - QUIET)) : n.cheer;
    for (const [need, v] of Object.entries(by)) k += v! * (need === 'cheer' ? grin : need === 'yawn' ? extra.yawn ?? 0 : need === 'blink' ? extra.blink ?? 0 : n[need as Need]);
    // An empty belly shows in the brow and the mouth; it's the weeks of it that hollow a face.
    if (by.hungry && (shape === 'gaunt' || shape === 'thin' || shape === 'hollow')) k += by.hungry * (n.wasted - 0.65 * n.hungry);
    out[shape] = clamp(k);
  }
  // A mouth can't grin and droop, nor a brow scowl and plead, all the way at once.
  for (const [a, b] of [['mouthSmile', 'mouthSad'], ['browAngry', 'browSad']]) { const sum = out[a] + out[b]; if (sum > 1) { out[a] /= sum; out[b] /= sum; } }
  return out;
}

/** Seconds each need is acted out while you stand, and how long till the next. */
export const TURN = { hold: 8.5, gap: 2.5, first: 0.5 };
/** From how strong a need shows in how you stand. */
const SHOWS: Partial<Record<Need, number>> = { cheer: 0.6, cold: 0.5, soaked: 0.5 };
/** The needs strong enough to act out, worst first. */
export const shown = (n: Needs): Need[] => NEEDS.filter((q) => q !== 'cheer' && n[q] >= (SHOWS[q] ?? 0.35)).sort((a, b) => n[b] - n[a]);
/**
 * What you're acting out, `still` seconds after you stopped: the worst first, then the others in turn, with a rest between.
 * `k` is how far into it you are, `t` the seconds since it began.
 */
export function stance(n: Needs, still: number): { need: Need; k: number; t: number } | null {
  if (n.cheer > SHOWS.cheer!) return { need: 'cheer', k: 1, t: still };
  const list = shown(n), at = still - TURN.first;
  if (!list.length || at < 0) return null;
  const ease = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); }, each = TURN.hold + TURN.gap, t = at % each, need = list[Math.floor(at / each) % list.length];
  return t < TURN.hold ? { need, t, k: ease(t / 0.9) * ease((TURN.hold - t) / 0.9) * (0.6 + 0.4 * clamp((n[need] - 0.35) / 0.35)) } : null;
}
