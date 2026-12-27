import { describe, it, expect } from 'vitest';
import { playBot, STRATEGY_KITS } from './bot';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { conditionCues, bodyOf, critical, swayAt, blinkGap, cueKey, NO_CUES, type Body, type Cues } from '../src/game/condition';
import { moodMatrix, NO_MOOD } from '../src/game/mood';
import { NEEDS, flavourMemo, flavourNext, FLAVOUR_GAP, type Feel } from '../src/game/flavour';
import { roughDuration, seasonLine, fireWords, nightWords, hungerWords, vitalsFlag } from '../src/ui/words';
import { snowStep, surfaceAt, conditionMix, meltHiss, fireMix, squelch, SQUEAK_BELOW, SLUSH_ABOVE } from '../src/ui/sound-mix';
import { ambienceMix } from '../src/ui/ambience';
import { Tile } from '../src/sim/world';

/** Issue #84: no bars, clock or °F during a run; the screen, the sound and a few words carry them. */
const HEALTHY: Body = { core: 98.6, feels: 60, hydration: 85, morale: 80, fatigue: 10, lost: 0, slow: 1, despair: 0, cut: -1 };
const at = (b: Partial<Body>) => conditionCues({ ...HEALTHY, ...b });
const DEGREES = /°|\d+ ?°?F\b/;
const CLOCK = /\d{1,2}:\d{2}\s?(AM|PM)/i;

describe('#84 condition cues', () => {
  it('a healthy day 1 shows nothing at all', () => {
    expect(at({})).toEqual(NO_CUES);
    const g = new Game(newGame('cues84', 0, STRATEGY_KITS.fisher));
    expect(conditionCues(bodyOf(g))).toEqual(NO_CUES);
  });

  it('each need crosses into its cue as it worsens, and never eases back as it gets worse', () => {
    const walk = (cue: keyof Cues, from: number, to: number, f: (x: number) => Partial<Body>) => {
      let last = -1;
      for (let k = 0; k <= 40; k++) {
        const v = at(f(from + ((to - from) * k) / 40))[cue];
        expect(v).toBeGreaterThanOrEqual(last);
        expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1);
        expect(Math.round(v * 20) / 20).toBe(v); // 0.05 steps
        last = v;
      }
      expect(last).toBeGreaterThan(0.5);
    };
    walk('frost', 98.6, 91, (x) => ({ core: x }));
    walk('frost', 60, -40, (x) => ({ feels: x }));
    walk('pulse', 98.6, 91, (x) => ({ core: x }));
    walk('desat', 98.6, 91, (x) => ({ core: x }));
    walk('gloom', 80, 0, (x) => ({ morale: x }));
    walk('desat', 80, 0, (x) => ({ morale: x }));
    walk('sway', 1, 1.4, (x) => ({ slow: x }));
    walk('thrum', 1, 1.4, (x) => ({ slow: x }));
    walk('blink', 10, 100, (x) => ({ fatigue: x }));
    walk('haze', 85, 0, (x) => ({ hydration: x }));
    walk('tunnel', 0, 0.3, (x) => ({ lost: x }));
    walk('heartbeat', 98.6, 89, (x) => ({ core: x }));
    walk('ringing', 85, 0, (x) => ({ hydration: x }));
  });

  it('the acceptance screens differ: cold, starving, exhausted, low morale, critical', () => {
    const cold = at({ core: 95 }), starving = at({ lost: 0.15, slow: 1.25 }), spent = at({ fatigue: 90 }), low = at({ morale: 10 });
    const crit = at({ core: 91.5 });
    expect(cold.frost).toBeGreaterThan(0.3); expect(cold.desat).toBeGreaterThan(0); expect(cold.tunnel).toBe(0);
    expect(starving.sway).toBeGreaterThan(0.5); expect(starving.frost).toBe(0);
    expect(spent.blink).toBeGreaterThan(0.5); expect(spent.sway).toBe(0);
    expect(low.gloom).toBeGreaterThan(0.7); expect(low.frost).toBe(0);
    expect(crit.tunnel).toBeGreaterThan(0.5); expect(crit.heartbeat).toBeGreaterThan(0.5); expect(crit.ringing).toBeGreaterThan(0);
    const keys = new Set([NO_CUES, cold, starving, spent, low, crit].map(cueKey));
    expect(keys.size).toBe(6);
  });

  it('near any medic pull counts as critical; a fresh cut or rock-bottom for a moment does not', () => {
    expect(critical({ ...HEALTHY, hydration: 0 })).toBe(1);
    expect(critical({ ...HEALTHY, lost: 0.3 })).toBe(1);
    expect(critical({ ...HEALTHY, cut: 3.9 * 1440 })).toBeGreaterThan(0.9);
    expect(critical({ ...HEALTHY, cut: 600 })).toBe(0);
    expect(critical({ ...HEALTHY, despair: 60, morale: 0 })).toBe(0);
  });

  it('the grade is untouched when fine, and greyer and bluer as it worsens', () => {
    const id = moodMatrix(NO_MOOD, 0, 0);
    expect(id.map((x) => +x.toFixed(6))).toEqual([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
    const grey = moodMatrix(NO_MOOD, 1, 0);
    expect(grey[0]).toBeLessThan(0.6); // red keeps less of itself...
    expect(grey[1]).toBeGreaterThan(0.3); // ...and borrows from green
    // A mid grey comes out a cold grey-blue, and a little flatter, at rock bottom.
    const m = moodMatrix(NO_MOOD, 0.8, 1), px = [0.5, 0.5, 0.5, 1];
    const out = [0, 1, 2].map((r) => m[r * 5] * px[0] + m[r * 5 + 1] * px[1] + m[r * 5 + 2] * px[2] + m[r * 5 + 3] * px[3] + m[r * 5 + 4]);
    expect(out[2]).toBeGreaterThan(out[0]);
    expect(Math.max(...out)).toBeLessThan(0.55);
  });

  it('sway drifts a few pixels and stops at once when you are fed; blinks come quicker when spent', () => {
    expect(swayAt(1234, 0)).toEqual({ x: 0, y: 0 });
    let max = 0;
    for (let t = 0; t < 20000; t += 50) { const s = swayAt(t, 1); max = Math.max(max, Math.hypot(s.x, s.y)); }
    expect(max).toBeGreaterThan(4); expect(max).toBeLessThan(14);
    expect(blinkGap(1, 0.5)).toBeLessThan(blinkGap(0.1, 0.5));
  });
});

describe('#84 flavour lines', () => {
  const feel = (f: Partial<Feel>): Feel => ({
    core: 98.6, feels: 60, stomach: 1500, slow: 1, hydration: 85, fatigue: 10, morale: 80, wetness: 0,
    sprain: false, cut: -1, burn: false, frostbite: false, sick: false, vitC: 100, lean: 0, ...f,
  });

  it('no line has a number in it', () => {
    for (const n of NEEDS) for (const stage of n.lines) for (const l of stage) expect(l).not.toMatch(/\d/);
  });

  it('a line only when something gets worse, at most one every two game hours, the same each time', () => {
    const memo = flavourMemo(feel({}), 1000);
    expect(flavourNext(feel({}), memo, 1200, 7, 3)).toBeNull();
    const first = flavourNext(feel({ hydration: 30 }), memo, 1300, 7, 3);
    expect(first).toBeTruthy();
    // Worse again straight away: held back until the gap has passed, then said.
    expect(flavourNext(feel({ hydration: 15 }), memo, 1310, 7, 3)).toBeNull();
    expect(flavourNext(feel({ hydration: 15 }), memo, 1300 + FLAVOUR_GAP, 7, 3)).toBeTruthy();
    // Same seed and day, same words.
    const again = flavourMemo(feel({}), 1000);
    expect(flavourNext(feel({ hydration: 30 }), again, 1300, 7, 3)).toBe(first);
  });

  it('easing off and getting worse again speaks again; loading a bad state says nothing straight away', () => {
    const memo = flavourMemo(feel({ fatigue: 90 }), 0);
    expect(flavourNext(feel({ fatigue: 90 }), memo, 500, 1, 1)).toBeNull();
    expect(flavourNext(feel({ fatigue: 20 }), memo, 1000, 1, 1)).toBeNull();
    expect(flavourNext(feel({ fatigue: 80 }), memo, 1200, 1, 1)).toBeTruthy();
  });

  it('the cold where you stand has its own lines, by how it feels', () => {
    const memo = flavourMemo(feel({}), 0);
    const l = flavourNext(feel({ feels: 0 }), memo, 500, 3, 30)!;
    expect(NEEDS.find((n) => n.id === 'air')!.lines[1]).toContain(l);
  });
});

describe('#84 words, not numbers', () => {
  it('durations in rough words', () => {
    expect(roughDuration(1)).toBe('a moment');
    expect(roughDuration(35)).toBe('a short while');
    expect(roughDuration(120)).toBe('an hour or two');
    expect(roughDuration(240)).toBe('a few hours');
    expect(roughDuration(480)).toBe('most of the day');
    expect(roughDuration(2400)).toBe('days of work');
    expect(roughDuration(600, true)).toBe('until morning');
  });

  it('the season line and the sleep panel never show a number', () => {
    for (let d = 1; d <= 40; d++) expect(seasonLine('Freeze-up', d < 22 ? 'open' : d < 25 ? 'thin' : 'solid', 22 - d)).not.toMatch(/\d/);
    for (const f of [null, 0, 30, 100, 500]) expect(fireWords(f).text).not.toMatch(/\d/);
    for (const t of [80, 50, 35, 10, -30]) expect(nightWords(t, true).text).not.toMatch(/\d/);
    expect(nightWords(10, false).warn).toBe(true);
    expect(hungerWords(3000, 500, true)).toEqual({ text: "You're going to bed hungry. Eat first or you'll lose weight overnight.", warn: true });
  });

  it('the testing flag brings the numbers back only when asked', () => {
    expect(vitalsFlag('', null)).toBe(false);
    expect(vitalsFlag('?local=1', '0')).toBe(false);
    expect(vitalsFlag('?local=1&vitals', null)).toBe(true);
    expect(vitalsFlag('', '1')).toBe(true);
  });

  it('days of play: no °F, clock or hours in the log, the journal or any action label', () => {
    for (const st of ['fisher', 'trapper'] as const) {
      const g = playBot('issue84', 3, STRATEGY_KITS[st], 30, st).game;
      for (const e of g.s.log) {
        expect(e.text, e.text).not.toMatch(DEGREES);
        expect(e.text, e.text).not.toMatch(CLOCK);
        expect(e.text, e.text).not.toMatch(/\d(\.\d)? hours?\b|\(\+?\d+ ?(h|min)\)/);
        expect(e.text, e.text).not.toMatch(/\d+% (of your|we pull)/);
      }
      for (const j of g.s.journal) expect(j.text, j.text).not.toMatch(/Weight \d|down \d|Morale \d/);
      for (const a of [...g.actionsHere(), ...g.craftOptions(), ...g.buildOptions()]) {
        if (/^(fuel-|bank|wait|sleep)/.test(a.id)) expect(a.label, a.label).not.toMatch(/\d+ ?(h|hours?|min)\b|\(\+/);
        // Audit (Dec 15): no label, and no "not yet" reason, counts hours or minutes.
        expect(a.label, a.label).not.toMatch(/\d+ ?(h|hours?|min)\b/);
        if (a.disabled) expect(a.disabled, a.disabled).not.toMatch(/\d+ ?(h|hours?|min)\b/);
      }
    }
  }, 60_000);

  it('the fire, wait and nap labels carry no hours', () => {
    const g = new Game(newGame('labels84', 0, STRATEGY_KITS.fisher));
    expect(g.sleepAction(60).label).toBe('Take a short nap');
    expect(g.sleepAction(180).label).toBe('Take a long nap');
    g.s.inv.log = 5; g.s.inv.stick = 5;
    g.s.structures.push({ id: 7, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 200, lastCheck: 0 } as never);
    const labels = g.fireActions(g.s.structures.at(-1)!).map((a) => a.label);
    expect(labels).toEqual(expect.arrayContaining(['Add a dry log to the fire', 'Bank the fire with 3 dry logs for the night', 'Add sticks to the fire']));
  });

  it('#101: no fire label shows a percent of your body (spruce tea had your vitamin C)', () => {
    const g = new Game(newGame('labels101', 0, STRATEGY_KITS.fisher));
    g.s.inv.log = 5; g.s.inv.stick = 5; g.s.inv.water = 2; g.s.inv.bough = 4;
    g.s.structures.push({ id: 7, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 200, lastCheck: 0 } as never);
    for (const vitC of [100, 42, 7]) {
      g.s.survivor.vitC = vitC;
      const labels = g.fireActions(g.s.structures.at(-1)!).map((a) => a.label);
      expect(labels).toContain('Brew spruce-needle tea (1 L water, 2 boughs)');
      for (const l of labels) expect(l, l).not.toMatch(/\d+ ?%/);
    }
  });
});

describe('#84 cues by ear', () => {
  it('snow squeaks in hard cold, crunches in between and slushes near the thaw', () => {
    expect(snowStep(SQUEAK_BELOW - 1)).toBe('squeak');
    expect(snowStep(20)).toBe('snow');
    expect(snowStep(SLUSH_ABOVE + 1)).toBe('slush');
    expect(surfaceAt(Tile.Forest, 0.8, 'open', -20)).toBe('squeak');
    expect(surfaceAt(Tile.Forest, 0.1, 'open', -20)).toBe('forest'); // no snow, no squeak
    expect(surfaceAt(Tile.Water, 0.8, 'solid', 34)).toBe('slush');
  });

  it('healthy: no heartbeat, ringing, thrum or dry swallows, and the wind as it is', () => {
    const m = conditionMix(NO_CUES);
    expect(m).toMatchObject({ heartEvery: 0, ring: 0, thrum: 0, dry: null, wind: 1, windHz: 1, ambWait: 1, ambLevel: 1 });
    const crit = conditionMix(at({ core: 91 }));
    expect(crit.heartEvery).toBeGreaterThan(0); expect(crit.ring).toBeGreaterThan(0); expect(crit.wind).toBeGreaterThan(1.3);
    const low = conditionMix(at({ morale: 5 }));
    expect(low.ambWait).toBeGreaterThan(2); expect(low.ambLevel).toBeLessThan(0.7);
    expect(conditionMix(at({ hydration: 10 })).dry).not.toBeNull();
    expect(conditionMix(at({ slow: 1.4 })).thrum).toBeGreaterThan(0);
  });

  it('soaked boots squelch; a fire in the snow hisses louder the colder it is', () => {
    expect(squelch(10)).toBe(0); expect(squelch(90)).toBe(1);
    expect(meltHiss(0, -30)).toBe(0);
    expect(meltHiss(0.8, -30)).toBeGreaterThan(meltHiss(0.8, 10));
    expect(fireMix(300, 0, 1, false, 1).hiss).toBeGreaterThan(fireMix(300, 0, 1, false, 0).hiss);
  });

  it('the dawn chorus: birds sing hardest in the first good light of the morning', () => {
    const base = { day: 5, dark: 0, place: 'forest' as const, weather: 'clear' as const, air: 40, frozen: false, hushed: false };
    const dawn = ambienceMix({ ...base, hour: 7.5, golden: true });
    const noon = ambienceMix({ ...base, hour: 12.5, golden: false });
    const dusk = ambienceMix({ ...base, hour: 17, golden: true });
    expect(dawn.song!).toBeGreaterThan(noon.song! * 2);
    expect(dusk.song!).toBeLessThan(dawn.song!);
  });
});

describe('#84 the leaderboard during a challenge', () => {
  it("shows a dash for the weight lost of anyone still out there, and real numbers once they're out", async () => {
    const { boardHtml } = await import('../src/ui/online');
    const now = Date.now();
    const info = { code: 'x', name: 'Test', seedText: 'x', startsAt: now - 86_400_000, endsAt: now + 5 * 86_400_000, hostId: 'a', blind: false };
    const row = (userId: string, status: string, lost: number, survivedMin: number) => ({ userId, name: userId, slot: 0, status, exitReason: null, survivedMin, weightLost: lost, fish: 1, updatedAt: now });
    // Not settled yet: the one who's out lasted longer than you have so far.
    const html = boardHtml(info, [row('me', 'in', 6.4, 3000), row('them', 'medical', 9.2, 5000)] as never, [], 'me');
    expect(html).not.toContain('6.4 lb');
    expect(html).toContain('9.2 lb');
    expect(html).toContain('—');
  });
});
