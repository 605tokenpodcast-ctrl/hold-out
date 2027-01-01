import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type GameState, type LogEntry } from '../src/sim/state';
import { setupOf } from '../src/sim/replay';
import { dayOf, hourOf, darkness } from '../src/sim/climate';
import { SHELTER_TYPES } from '../src/sim/data';
import { SIM_VERSION } from '../src/sim/version';
import { storyFacts, storyLines, replayStory, tourState } from '../src/ui/story';
import { DEADLINE_REASON, type PlayerRow } from '../src/net/backend';
import { STRATEGY_KITS } from './bot';
import { playExpert } from './expert';

/**
 * #120 the week's-end story and #124 the camp tour (owner's picks, Dec 15). Both come from replaying a
 * finished run's log, so they show what really happened, not what a save says.
 */
const row = (over: Partial<PlayerRow> = {}): PlayerRow => ({
  userId: 'u1', name: 'Robin', slot: 0, status: 'medical', survivedMin: 20 * 1440, weightLost: 18.2, fish: 0,
  exitReason: 'Medical pull: Your core temperature dropped too far.', ...over,
} as PlayerRow);

const ui = Object.values(import.meta.glob('../src/ui/ui.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
const scene = Object.values(import.meta.glob('../src/game/WorldScene.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;

// One real run (a careful fisher, 30 days) shared by the tests below; each takes a copy.
let run: GameState | null = null;
const played = (): { s: GameState } => {
  run ??= playExpert('story-a', 0, STRATEGY_KITS.fisher, 30, 'fisher').game.s;
  return { s: JSON.parse(JSON.stringify(run)) as GameState };
};

describe('#120 week\'s-end story', () => {

  it('replays a finished run from its log to exactly where the run got to, and reads every line it wrote', () => {
    const { s } = played();
    const f = replayStory(setupOf(s), s.inputs!)!;
    expect(f.state.minute).toBe(s.minute);
    expect(f.state.survivor.weight).toBe(s.survivor.weight);
    expect(f.state.inputs).toBeUndefined(); // the worker doesn't post the log back
    expect(f.facts.fish).toBe(s.stats.fishCaught);
    expect(f.facts.fish).toBeGreaterThan(0);
    expect(f.facts.fireDay).toBe(1);
    expect(f.facts.shelter).not.toBeNull();
    // The facts saw lines the save has long since dropped (it keeps 200).
    expect(s.log.length).toBe(200);
    expect(s.log.some((e) => /^The fire catches\./.test(e.text) && dayOf(e.minute) === 1)).toBe(false);
  });

  it('won\'t make up a story for a run this game can\'t replay exactly', () => {
    const { s } = played();
    expect(replayStory(setupOf(s), [['v', SIM_VERSION - 1], ...s.inputs!.slice(1)])).toBeNull();
    expect(replayStory(setupOf(s), [])).toBeNull();
    // Inputs that don't replay (an action that was never on offer).
    expect(replayStory(setupOf(s), [...s.inputs!.slice(0, 3), ['a', 'fell', 'Fell a tree that is not there', 0, 0]])).toBeNull();
  });

  it('reads the moments off the log lines', () => {
    const s = newGame('story-b', 0, STRATEGY_KITS.hunter, 'Robin');
    const L = (day: number, text: string): LogEntry => ({ minute: (day - 1) * 1440 + 600, text });
    const f = storyFacts(s, [
      L(1, 'The fire catches.'), L(3, 'The fire catches.'),
      L(2, 'Tarp lean-to finished.'), L(9, 'A-frame shelter finished.'), L(12, 'Debris hut finished.'),
      L(5, 'You took down a deer! You pack out 9,000 calories of meat.'),
      L(6, 'A bull answered, grunting, and came crashing through the willows straight to you.'),
      L(7, 'The snare caught a snowshoe hare! (1,100 cal)'), L(8, 'Got a grouse (500 cal).'),
      L(10, 'You set the wire. A big beaver, heavy with fat: 5,000 calories of dark meat.'),
      L(11, 'A bear raided your camp in the night.'), L(11, 'A bear came through camp again.'), L(14, 'A bear came through camp.'),
      L(15, 'The shelf ice gives way and you go in to the waist.'),
      L(20, 'A moose, half eaten, the snow trampled all round it.'),
    ]);
    expect(f.fireDay).toBe(1);
    expect(f.shelter?.day).toBe(9); // the A-frame, not the later (worse) debris hut
    expect(SHELTER_TYPES).toContain(f.shelter!.type);
    expect(f.big).toEqual(['deer', 'moose']);
    expect(f.small).toBe(2);
    expect(f.beaver).toBe(1);
    expect(f.bear).toEqual([11, 14]);
    expect(f.ice).toBe(15);
    expect(f.wolfKill).toBe(true);
  });

  it('tells the run in a few plain sentences, they/them after the name, and ends with how it ended', () => {
    const { s } = played();
    const f = replayStory(setupOf(s), s.inputs!)!.facts;
    const lines = storyLines(row({ fish: f.fish }), f);
    expect(lines[0]).toMatch(/^Robin had a fire going on day 1 and (built|finished) an? /);
    expect(lines.join(' ')).toMatch(/They lived on \d+ fish/);
    expect(lines.at(-1)).toBe('After 20.0 days the medics pulled them out: Your core temperature dropped too far.');
    expect(lines.join(' ')).not.toMatch(/\b(he|she|his|her)\b/i);
    // Without facts: just the ending.
    const none = storyLines(row({ status: 'won', survivedMin: 7 * 1440 }), null);
    expect(none.at(-1)).toBe('They held out 7.0 days and won the week.');
    // Still out there at the deadline: that's how it ended, not a reason for being flown out.
    expect(storyLines(row({ status: 'evac', exitReason: DEADLINE_REASON }), null).at(-1)).toBe('They were still out there when the week ended, after 20.0 days.');
    // A thin run says so.
    const thin = storyLines(row(), { ...f, fireDay: null, shelter: null, fish: 0, biggest: null, big: [], small: 0, beaver: 0, wolfKill: false });
    expect(thin[0]).toBe('Robin never got a fire going and never built a real shelter.');
    expect(thin[1]).toBe('Almost nothing came to the pot.');
  });
});

describe('#124 camp tour', () => {
  it('a copy of the finished run to walk round: no ending, daylight, a rested visitor by the best shelter', () => {
    const { s } = played();
    s.exit ??= { kind: 'evac', reason: 'test', minute: s.minute };
    s.survivor.wetness = 90; s.survivor.sprainMin = 300; s.frostbite = 500;
    const g0 = new Game(JSON.parse(JSON.stringify(s)));
    const t = tourState(s, (x, y) => g0.canWalk(x, y));
    expect(s.exit).not.toBeNull(); // the original is untouched
    expect(t.exit).toBeNull();
    expect(t.inputs).toBeUndefined();
    expect(darkness(dayOf(t.minute), hourOf(t.minute))).toBeLessThanOrEqual(0.3);
    expect(dayOf(t.minute)).toBe(dayOf(s.minute));
    expect(t.survivor.wetness).toBe(0);
    expect(t.survivor.sprainMin).toBe(0);
    expect(t.frostbite).toBe(0);
    expect(t.structures).toEqual(s.structures); // the camp as they left it
    const g = new Game(t);
    expect(g.canWalk(Math.floor(t.x), Math.floor(t.y))).toBe(true);
    const home = t.structures.find((x) => x.built && SHELTER_TYPES.includes(x.type));
    if (home) expect(Math.hypot(home.x + 0.5 - t.x, home.y + 0.5 - t.y)).toBeLessThan(1.5);
    // Held at this minute, walking round changes nothing: time doesn't pass and nothing is logged as a move.
    g.maxMinute = g.s.minute;
    const before = JSON.stringify(g.s.survivor), m = g.s.minute;
    g.realTick(30, true);
    g.enterTile(g.tx, g.ty + 1);
    expect(g.s.minute).toBe(m);
    expect(JSON.stringify(g.s.survivor)).toBe(before);
  });

  it('the game screen has a tour mode: no saving, no session, the clock held, walking allowed', () => {
    expect(ui).toMatch(/touring/);
    expect(ui).toMatch(/save\(\) \{\s*if \(this\.game && !this\.touring\b/);
    expect(scene).toMatch(/frozen = g\.atLimit\(\) && !g\.s\.exit && !this\.ui\.touring/);
  });
});
