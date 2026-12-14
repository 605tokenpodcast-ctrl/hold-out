/**
 * #84: now and then, a line about how you feel, when something gets worse. They stand in for the
 * bars that are gone: no numbers, never the medics' voice, and rare. A line shows only when a need
 * crosses into a worse stage, at most one every two game hours; a stage that crossed during the
 * wait shows later if it's still true. Picked by a hash of the seed and the day, so the same run
 * says the same thing; never the sim's rng. UI only: these go to the log on screen, not to the
 * sim's log or the save.
 */
import { hash2 } from '../sim/rng';
import { VITC_WARN, LEAN_WARN } from '../sim/balance';
import type { Game } from '../sim/game';

/** Game minutes between two lines. */
export const FLAVOUR_GAP = 120;

/** Everything the lines read, as plain numbers (tests build these by hand). */
export interface Feel {
  core: number; feels: number; stomach: number; slow: number; hydration: number; fatigue: number; morale: number;
  wetness: number; sprain: boolean; cut: number; burn: boolean; frostbite: boolean; sick: boolean; vitC: number; lean: number;
}

type Need = { id: string; stage: (f: Feel) => number; lines: string[][] };

/** In order of how much they matter: the first one worsening gets the line. lines[k - 1] for stage k. */
export const NEEDS: Need[] = [
  { id: 'cold', stage: (f) => (f.core < 93.5 ? 3 : f.core < 95 ? 2 : f.core < 96.5 ? 1 : 0), lines: [
    ["Your hands won't stop shaking.", 'The cold has got into your bones.', 'You can\'t stop shivering.'],
    ["You can't feel your fingers.", 'Your thoughts are slow and thick with cold.', 'Your jaw aches from clenching against the cold.'],
    ['Your legs won\'t do what you tell them.', 'You stop shivering, and that scares you more than the shaking did.'],
  ] },
  { id: 'thirst', stage: (f) => (f.hydration < 8 ? 3 : f.hydration < 20 ? 2 : f.hydration < 40 ? 1 : 0), lines: [
    ['Your mouth is dry as bark.', 'Your lips are cracking.', 'You keep running your tongue over dry teeth.'],
    ['Your head pounds.', 'Swallowing hurts.'],
    ['The world swims when you stand.', 'Your heart flutters and your head spins.'],
  ] },
  { id: 'hunger', stage: (f) => (f.slow >= 1.25 ? 3 : f.slow >= 1.1 ? 2 : f.stomach < 150 ? 1 : 0), lines: [
    ['Your stomach is a hollow ache.', 'You keep thinking about bread.', "You'd trade anything for a hot meal."],
    ["You're light-headed when you stand up.", 'Your arms feel like they belong to someone else.', 'Every job takes more out of you than it should.'],
    ['You stumble over nothing.', 'Your body is eating itself to keep going.'],
  ] },
  { id: 'cut', stage: (f) => (f.cut > 1440 ? 2 : f.cut >= 0 ? 1 : 0), lines: [
    ['The cut stings every time you grip something.'],
    ['The cut is hot and swollen.', 'Red streaks are creeping out from the cut.'],
  ] },
  { id: 'sprain', stage: (f) => (f.sprain ? 1 : 0), lines: [['Your ankle throbs with every step.', 'You favour your bad ankle.']] },
  { id: 'burn', stage: (f) => (f.burn ? 1 : 0), lines: [['Your burned hand stings when you work.']] },
  { id: 'frostbite', stage: (f) => (f.frostbite ? 1 : 0), lines: [['Your fingertips are white and wooden.', "Your toes won't warm up."]] },
  { id: 'sick', stage: (f) => (f.sick ? 1 : 0), lines: [['Your gut cramps and your skin is clammy.', 'You feel feverish and weak.']] },
  { id: 'tired', stage: (f) => (f.fatigue > 96 ? 3 : f.fatigue > 88 ? 2 : f.fatigue > 75 ? 1 : 0), lines: [
    ['Your eyes keep closing.', 'You yawn so hard your jaw cracks.'],
    ['You catch yourself drifting off on your feet.', 'Everything feels far away.'],
    ['You can barely keep your eyes open.'],
  ] },
  { id: 'wet', stage: (f) => (f.wetness > 75 ? 2 : f.wetness > 40 ? 1 : 0), lines: [
    ['Your clothes are soaked through.', 'Cold water squelches in your boots.'],
    ["You're wet to the skin, and the wind finds every bit of it."],
  ] },
  { id: 'gloom', stage: (f) => (f.morale < 10 ? 3 : f.morale < 25 ? 2 : f.morale < 40 ? 1 : 0), lines: [
    ['Home has never felt so far away.', 'You talk to the fire for a while.', 'You think about the people waiting for you.'],
    ["You wonder what you're doing out here.", 'The quiet presses in on you.'],
    ["You can't remember the last time you smiled.", "Some mornings you can't see the point."],
  ] },
  { id: 'scurvy', stage: (f) => (f.vitC < VITC_WARN ? 1 : 0), lines: [['Your gums bleed when you chew.', "Old scrapes won't heal."]] },
  { id: 'lean', stage: (f) => (f.lean >= LEAN_WARN ? 1 : 0), lines: [["You crave fat. Meat alone isn't filling you."]] },
  // The cold where you stand, by how it feels (fire and shelter count): the air you breathe.
  { id: 'air', stage: (f) => (f.feels < -10 ? 3 : f.feels < 10 ? 2 : f.feels < 28 ? 1 : 0), lines: [
    ['Your breath smokes in the air.', 'Frost feathers the edge of your hood.'],
    ['The snow squeaks under your boots.', 'Your eyelashes freeze together.', 'The cold bites the inside of your nose.'],
    ['The air hurts to breathe.', 'Your nostrils freeze shut with each breath.', 'A tree cracks like a gunshot in the cold.'],
  ] },
];

export interface FlavourMemo { stages: number[]; last: number }

export function feelOf(g: Game): Feel {
  const v = g.s.survivor;
  return {
    core: v.core, feels: g.feelsLike().temp, stomach: v.stomach, slow: g.hungerSlow(), hydration: v.hydration, fatigue: v.fatigue,
    morale: v.morale, wetness: v.wetness, sprain: v.sprainMin > 0, cut: v.cut, burn: (g.s.burnMin ?? 0) > 0, frostbite: g.s.frostbite > 0,
    sick: v.illnessMin > 0, vitC: v.vitC ?? 100, lean: g.s.leanDays ?? 0,
  };
}

/** Starting (or loading) a run: how things stand now, so nothing is said about it straight away. */
export function flavourMemo(f: Feel, minute: number): FlavourMemo {
  return { stages: NEEDS.map((n) => n.stage(f)), last: minute - FLAVOUR_GAP / 2 };
}

/**
 * The next line, if any. Stages that eased are remembered at once (so getting worse again says
 * something again); the first need that worsened gets a line once the gap has passed.
 */
export function flavourNext(f: Feel, memo: FlavourMemo, minute: number, seed: number, day: number): string | null {
  const now = NEEDS.map((n) => n.stage(f));
  for (let i = 0; i < now.length; i++) if (now[i] < memo.stages[i]) memo.stages[i] = now[i];
  if (minute - memo.last < FLAVOUR_GAP) return null;
  const i = now.findIndex((s, k) => s > memo.stages[k]);
  if (i < 0) return null;
  memo.stages[i] = now[i];
  memo.last = minute;
  const lines = NEEDS[i].lines[Math.min(now[i], NEEDS[i].lines.length) - 1];
  return lines[hash2(seed, day * 256 + i * 8 + now[i]) % lines.length];
}

export const flavourStart = (g: Game) => flavourMemo(feelOf(g), g.s.minute);
export const flavourStep = (g: Game, memo: FlavourMemo) => flavourNext(feelOf(g), memo, g.s.minute, g.s.seed, g.day);
