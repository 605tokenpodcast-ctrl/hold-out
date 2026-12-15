// #121: two #117 follow-ups. A wild challenge can't hold a run on rules from before wild existed; and
// the bold bear or wolf night never claims it took food you didn't have.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, hashSeed, START_MINUTE, type Input } from '../src/sim/state';
import { wildEvents, type WildKind } from '../src/sim/wild-days';
import * as WILD from '../src/sim/wild';
import { judge, setupOf, type Rules } from '../src/sim/replay';
import { SERVED_UNTIL, SIM_VERSION } from '../src/sim/version';
import { playBot, STRATEGY_KITS } from './bot';
import * as B from '../src/sim/balance';

const KIT = STRATEGY_KITS.fisher;
const OPENED = Date.parse('2026-12-15T14:00:00Z'); // after v16 went live, inside v15's grace
const RULES: Rules = { version: SIM_VERSION, servedUntil: SERVED_UNTIL };

describe('#121: a wild challenge only holds runs on wild rules', () => {
  // A client that knows nothing of wild challenges (v15 or older) plays the luck-free game.
  const r = playBot('wa389', 0, KIT, 25, 'fisher');
  const s = r.game.s, inputs = s.inputs!;
  const claim = { status: 'in' as const, survivedMin: r.game.survivedMinutes(), weightLost: s.survivor.startWeight - s.survivor.weight };
  const as = (v: number): Input[] => inputs.map((x, i) => (i === 0 ? (['v', v] as Input) : x));
  const wild = { ...setupOf(s), challenge: 'w-x', mode: 'wild' as const, opened: OPENED };
  const std = { ...setupOf(s), challenge: 'w-x', opened: OPENED };

  it('a run claiming v15 or older in a wild challenge is bad, not a grey "other version" dot', () => {
    expect(inputs[0]).toEqual(['v', SIM_VERSION]);
    for (const v of [15, 14, 9, 1]) {
      const j = judge(wild, as(v), claim, RULES);
      expect(j.verdict, `v${v}: ${j.why}`).toBe('bad');
      expect(j.why).toMatch(/wild challenges began with rules v16/);
    }
    // Carried across an update partway (a second marker): still bad if any part claims older rules.
    const carried: Input[] = [['v', 15], ...inputs.slice(1, 40), ['v', SIM_VERSION], ...inputs.slice(40)];
    expect(judge(wild, carried, claim, RULES).verdict).toBe('bad');
  });

  it('in a standard challenge the same v15 run still gets the grey dot while v15 is in its grace', () => {
    expect(OPENED).toBeLessThan(SERVED_UNTIL[15]);
    expect(judge(std, as(15), claim, RULES).verdict).toBe('old');
  });

  it('wild runs on today\'s rules are judged by their replay as before', () => {
    expect(judge(wild, inputs, claim, RULES).verdict).toBe('bad'); // it dodged the luck: the replay meets it
    const w = playBot('wa389', 0, KIT, 40, 'fisher', 0, 'wild');
    const wc = { status: w.game.s.exit!.kind as 'medical', survivedMin: w.game.survivedMinutes(), weightLost: w.game.s.survivor.startWeight - w.game.s.survivor.weight };
    expect(judge({ ...setupOf(w.game.s), mode: 'wild', opened: OPENED }, w.game.s.inputs!, wc, RULES).verdict).toBe('ok');
  });
});

describe('#121: the bold night tells the truth about your food', () => {
  const seedWhere = (prefix: string, want: (seed: number) => boolean) => {
    for (let i = 0; i < 20000; i++) if (want(hashSeed(prefix + i))) return prefix + i;
    throw new Error('no seed');
  };
  /** A wild camp on the night of `kind`, whose shared roll is past a charge even in the dark. */
  const night = (kind: WildKind, fresh: number, fire = false) => {
    const text = seedWhere(kind, (sd) => { const e = wildEvents(sd).find((x) => x.kind === kind); return !!e && WILD.predatorDice(sd, e.start) >= B.WILD_PREDATOR_DARK; });
    const day = wildEvents(hashSeed(text)).find((x) => x.kind === kind)!.start;
    const s = newGame(text, 0, KIT, 'You', 'wild');
    s.challenge = 'c-' + text;
    s.minute = START_MINUTE - (START_MINUTE % 1440) + (day - 1) * 1440 + 2 * 60 - 1;
    s.lastDay = day;
    const g = new Game(s);
    const x = Math.floor(g.s.x), y = Math.floor(g.s.y);
    if (fire) g.s.structures.push({ id: g.s.nextStructId++, type: 'campfire', x, y, progress: 9999, built: true, fuel: 600, lastCheck: g.s.minute });
    for (const k of ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'fat']) g.s.inv[k] = 0;
    g.s.inv.fish_raw = fresh;
    g.s.carcass = null;
    const n0 = g.s.log.length, m0 = g.s.survivor.morale;
    g.nightEvents();
    return { g, said: g.s.log.slice(n0).map((l) => l.text), morale: m0 - g.s.survivor.morale };
  };

  for (const kind of ['bear', 'wolves'] as const) {
    it(`${kind}: with nothing fresh in camp it comes, frightens you, and says nothing about taking food`, () => {
      const empty = night(kind, 0);
      expect(empty.g.s.exit).toBeNull();
      expect(empty.said.length).toBeGreaterThan(0);
      for (const l of empty.said) expect(l).not.toMatch(/food|took|got most/i);
      expect(empty.morale).toBe(15); // the fright, as before (no rules change)
      // With fresh food out it takes most of it, and says so.
      const full = night(kind, 2000);
      expect(full.g.s.exit).toBeNull();
      expect(full.g.count('fish_raw')).toBe(700);
      expect(full.said.some((l) => /got most of your fresh food/.test(l))).toBe(true);
      expect(full.morale).toBe(15);
    });
  }
});
