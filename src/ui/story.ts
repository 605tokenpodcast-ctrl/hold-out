/**
 * #120 the week's-end story: when a challenge is over, a few lines on how each player's run went,
 * with their photos. The facts come from replaying the run (every log line it wrote, not just the
 * last 200 a save keeps), so nothing here takes a player's word for it. Pure: tests and the
 * replay worker use it too.
 */
import type { GameState, Input, LogEntry } from '../sim/state';
import { recipe, SHELTER_TYPES, type StructureType } from '../sim/data';
import { dayOf, hourOf, darkness, MIN_PER_DAY } from '../sim/climate';
import { replay, versionsIn, type RunSetup } from '../sim/replay';
import { SIM_VERSION } from '../sim/version';
import { DEADLINE_REASON, type PlayerRow } from '../net/backend';

/** Shelters, best last: the story names the best one finished. */
const SHELTERS: StructureType[] = ['leanto', 'debris', 'aframe', 'quinzhee', 'cabin'];

export interface StoryFacts {
  /** Day the first fire caught. */
  fireDay: number | null;
  /** The best shelter finished, and on what day. */
  shelter: { type: StructureType; day: number } | null;
  fish: number;
  biggest: { lb: number; name: string } | null;
  /** Deer and moose (shot, called in), in order. */
  big: string[];
  /** Hares, rabbits, squirrels, grouse, ptarmigan. */
  small: number;
  beaver: number;
  /** Days a bear came into camp. */
  bear: number[];
  /** Day they went through the ice, if they did. */
  ice: number | null;
  /** Took meat off the wolves' kill. */
  wolfKill: boolean;
  /** Pieces carved by the fire. */
  carved: string[];
  frostbite: boolean;
  aurora: boolean;
  photos: number;
}

/** Reads the facts off a replayed run and every log line it wrote along the way. */
export function storyFacts(s: GameState, lines: readonly LogEntry[]): StoryFacts {
  const f: StoryFacts = {
    fireDay: null, shelter: null, fish: s.stats.fishCaught,
    biggest: s.stats.biggestFishLb ? { lb: s.stats.biggestFishLb, name: s.stats.biggestFishName } : null,
    big: [], small: 0, beaver: 0, bear: [], ice: null, wolfKill: false,
    carved: [...(s.carved ?? [])], frostbite: (s.frostbite ?? 0) > 0,
    aurora: (s.photos ?? []).some((p) => p.kind === 'aurora'), photos: (s.photos ?? []).length,
  };
  const byName = new Map(SHELTERS.map((t) => [recipe(t).name, t]));
  for (const e of lines) {
    const t = e.text, day = dayOf(e.minute);
    // #122: building a campfire lights it ("Campfire finished."); "The fire catches." is a relight.
    if (f.fireDay === null && /^(Campfire finished|The fire catches)\./.test(t)) f.fireDay = day;
    const done = /^(.+) finished\.$/.exec(t);
    const built = done ? byName.get(done[1]) : undefined;
    if (built && (!f.shelter || SHELTERS.indexOf(built) > SHELTERS.indexOf(f.shelter.type))) f.shelter = { type: built, day };
    const kill = /^You took down a (deer|moose)!/.exec(t);
    if (kill) f.big.push(kill[1]);
    if (/^A bull answered/.test(t)) f.big.push('moose');
    if (/^The snare caught a |^Got a (grouse|ptarmigan)/.test(t)) f.small++;
    if (/A big beaver, heavy with fat/.test(t)) f.beaver++;
    // #122: and a bear met with the spray ("A bear came into camp in the night. You fired the bear spray...").
    if (/^A bear (raided your camp|came (through|into) camp)/.test(t) && !f.bear.includes(day)) f.bear.push(day);
    if (f.ice === null && /plunge into black water|^The (shelf|creek) ice gives way/.test(t)) f.ice = day;
    if (/^A moose, half eaten/.test(t)) f.wolfKill = true;
  }
  return f;
}

/** A finished run played out again: where it ended up (for the camp tour) and the story's facts. */
export interface FinishedRun { state: GameState; facts: StoryFacts }

/**
 * Replays a finished run from its log. Null if this game can't replay it exactly (other rules, or
 * it doesn't replay). The state comes back without its input log, which nothing here needs.
 */
export function replayStory(setup: RunSetup, inputs: readonly Input[]): FinishedRun | null {
  if (!inputs.length || versionsIn(inputs).some((v) => v !== SIM_VERSION)) return null;
  const lines: LogEntry[] = [];
  const r = replay(setup, inputs, (e) => lines.push(e));
  if (r.failedAt !== null) return null;
  const s = r.game.s;
  delete s.inputs; delete s.inputsSent;
  return { state: s, facts: storyFacts(s, lines) };
}

/**
 * #124 camp tour: a copy of a finished run to walk round. The clock is stopped (the caller holds it
 * at this minute), it's daylight, the walker is rested, dry and well (they're a visitor, not the
 * player at the end of their run), and they start by the camp's best shelter, or the fire.
 */
export function tourState(s: GameState, canWalk: (x: number, y: number) => boolean = () => true): GameState {
  const t = JSON.parse(JSON.stringify(s)) as GameState;
  t.exit = null;
  delete t.inputs; delete t.inputsSent;
  Object.assign(t.survivor, {
    core: 98.6, stomach: 1500, weight: t.survivor.startWeight, hydration: 85, morale: 80, fatigue: 10, wetness: 0,
    cut: -1, sprainMin: 0, illnessMin: 0, hypoMin: 0, dehydMin: 0, vitC: 100,
  });
  t.frostbite = 0; t.glare = 0; t.snowBlindMin = 0; t.coatOpen = false; if (t.mind) t.mind.shut = 0;
  const day = dayOf(t.minute);
  if (darkness(day, hourOf(t.minute)) > 0.3) t.minute = (day - 1) * MIN_PER_DAY + 12 * 60;
  const built = t.structures.filter((x) => x.built);
  const shelters = built.filter((x) => SHELTER_TYPES.includes(x.type));
  const home = shelters.sort((a, b) => SHELTERS.indexOf(b.type) - SHELTERS.indexOf(a.type))[0] ?? built.find((x) => x.type === 'campfire');
  // Just in front of it if that's ground you can stand on; otherwise where the run ended.
  if (home && canWalk(home.x, home.y + 1)) { t.x = home.x + 0.5; t.y = home.y + 1.5; }
  return t;
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const a = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

/** How the run ended, in a few words, from the board's own row. */
function ending(p: PlayerRow): string {
  const days = (p.survivedMin / 1440).toFixed(1);
  const why = (p.exitReason ?? '').replace(/^(Medical pull|Emergency evacuation|Medical check-in): /, '').replace(/\.$/, '');
  if (p.status === 'won') return `They held out ${days} days and won the week.`;
  if (p.status === 'medical') return `After ${days} days the medics pulled them out${why ? `: ${why}` : ''}.`;
  if (p.exitReason === DEADLINE_REASON) return `They were still out there when the week ended, after ${days} days.`;
  if (p.status === 'evac') return `After ${days} days they were flown out${why ? `: ${why}` : ''}.`;
  if (p.status === 'tapout') return `They went home after ${days} days.`;
  return `They were still out there after ${days} days.`;
}

/**
 * The story, a few short sentences. Without facts (a run on another version of the game, or one with
 * no saved moves) it is just how long they lasted and how it ended.
 */
export function storyLines(p: PlayerRow, f: StoryFacts | null): string[] {
  const out: string[] = [];
  if (!f) return [`${p.name}'s run can't be replayed here, so only the ending is known.`, ending(p)];
  // Fire and shelter.
  const fire = f.fireDay === null ? `${p.name} never got a fire going` : `${p.name} had a fire going on day ${f.fireDay}`;
  const shelter = f.shelter ? `${f.shelter.type === 'cabin' ? 'finished' : 'built'} ${a(recipe(f.shelter.type).name.toLowerCase())} on day ${f.shelter.day}` : 'never built a real shelter';
  out.push(`${fire} and ${shelter}.`);
  // The pot.
  const food: string[] = [];
  if (f.fish) food.push(`${plural(f.fish, 'fish', 'fish')}${f.biggest ? ` (the biggest ${a(`${f.biggest.lb} lb ${f.biggest.name}`)})` : ''}`);
  const deer = f.big.filter((k) => k === 'deer').length, moose = f.big.filter((k) => k === 'moose').length;
  if (deer) food.push(deer === 1 ? 'a deer' : plural(deer, 'deer', 'deer'));
  if (moose) food.push(moose === 1 ? 'a moose' : plural(moose, 'moose', 'moose'));
  if (f.beaver) food.push(f.beaver === 1 ? 'a beaver' : plural(f.beaver, 'beaver'));
  if (f.small) food.push(`${f.small === 1 ? 'one hare or bird' : `${f.small} hares and birds`}`);
  if (f.wolfKill) food.push('meat cut from a wolf kill');
  out.push(food.length ? `They lived on ${list(food)}.` : 'Almost nothing came to the pot.');
  // Trouble.
  const trouble: string[] = [];
  if (f.bear.length) trouble.push(f.bear.length === 1 ? `a bear came into camp on day ${f.bear[0]}` : `bears came into camp ${plural(f.bear.length, 'time')}`);
  if (f.ice !== null) trouble.push(`they went through the ice on day ${f.ice}`);
  if (f.frostbite) trouble.push('the cold took a bite out of their fingers');
  if (trouble.length) { const t = list(trouble); out.push(`${t[0].toUpperCase()}${t.slice(1)}.`); }
  // The good evenings.
  const good: string[] = [];
  if (f.carved.includes('figure')) good.push('carved a little figure to keep them company');
  if (f.aurora) good.push('saw the northern lights');
  if (good.length) out.push(`They ${list(good)}.`);
  out.push(ending(p));
  return out;
}
