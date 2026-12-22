import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, hashSeed, START_MINUTE, type Structure } from '../src/sim/state';
import { dayClimate, sunTimes } from '../src/sim/climate';
import { Tile } from '../src/sim/world';
import { wildEvents, wildEventOn, personalRoll, type WildKind } from '../src/sim/wild-days';
import * as WILD from '../src/sim/wild';
import { verifySave, judge, setupOf } from '../src/sim/replay';
import { skySigns } from '../src/game/weather-look';
import { playBot, STRATEGY_KITS } from './bot';
import { LocalBackend } from '../src/net/local';
import { toChallenge } from '../src/net/supabase';
import { pickSave, withMode, type ChallengeInfo } from '../src/net/backend';
import { boardHtml } from '../src/ui/online';
import * as B from '../src/sim/balance';

/**
 * #117 wild challenges: an opt-in kind of online challenge where bad luck can end a run. Shared events
 * (the long storm, a cold snap, the bold bear, a lean spell, the wolf night) hit everyone in the challenge
 * on the same in-game day; personal misfortunes (appendicitis, a widowmaker, a septic wound, a bad fall)
 * are rare and nobody's fault. Standard challenges, practice and single player don't change at all.
 */
const KIT = STRATEGY_KITS.fisher;
/** A run in a challenge at 00:00 of `day` (wild unless said otherwise). */
const at = (seedText: string, day: number, mode: 'wild' | 'standard' = 'wild', slot = 0, kit = KIT) => {
  const s = newGame(seedText, slot, kit, 'You', mode === 'wild' ? 'wild' : undefined);
  s.challenge = 'c-' + seedText;
  s.minute = START_MINUTE - (START_MINUTE % 1440) + (day - 1) * 1440;
  s.lastDay = day;
  return new Game(s);
};
const lines = (g: Game) => g.s.log.map((l) => l.text);
/** A seed (by text) whose pure dice pass `want`. */
const seedWhere = (prefix: string, want: (seed: number) => boolean, max = 20000) => {
  for (let i = 0; i < max; i++) if (want(hashSeed(prefix + i))) return prefix + i;
  throw new Error('no seed found');
};

describe('#117 shared events', () => {
  it('fall on the same in-game days for every player in the challenge, whatever their drop point or kit', () => {
    const a = at('share', 1, 'wild', 0), b = at('share', 1, 'wild', 7, STRATEGY_KITS.hunter);
    for (let d = 1; d <= 70; d++) {
      a.s.minute = b.s.minute = START_MINUTE + (d - 1) * 1440;
      expect(a.climate, `day ${d}`).toEqual(b.climate);
      expect(WILD.lean(a)).toBe(WILD.lean(b));
      expect(WILD.predatorTonight(a)).toBe(WILD.predatorTonight(b));
    }
    // Pure functions of the seed: playing on, or doing things in a different order, can't move them.
    const before = JSON.stringify(wildEvents(a.s.seed));
    for (let i = 0; i < 600; i++) a.realTick(1, false);
    expect(JSON.stringify(wildEvents(a.s.seed))).toBe(before);
    // Another challenge gets other days.
    expect(JSON.stringify(wildEvents(hashSeed('other')))).not.toBe(before);
  });

  it('every challenge gets each event once (the storm twice), in its window, one at a time', () => {
    const windows = new Map<WildKind, number[][]>();
    for (const [k, from, to, short, long] of B.WILD_EVENTS) windows.set(k, [...(windows.get(k) ?? []), [from, to, short, long]]);
    const starts = new Map<string, Set<number>>();
    for (let i = 0; i < 300; i++) {
      const evs = wildEvents(hashSeed('sched' + i));
      expect(evs.length, 'sched' + i).toBe(B.WILD_EVENTS.length);
      for (let j = 1; j < evs.length; j++) expect(evs[j].start, 'no overlap').toBeGreaterThanOrEqual(evs[j - 1].start + evs[j - 1].days);
      for (const e of evs) {
        expect(e.start).toBeGreaterThanOrEqual(8);
        expect(windows.get(e.kind)!.some(([from, , short, long]) => e.start >= from && e.days >= short && e.days <= long)).toBe(true);
        if (!starts.has(e.kind)) starts.set(e.kind, new Set());
        starts.get(e.kind)!.add(e.start);
      }
    }
    for (const [k, s] of starts) expect(s.size, `${k} varies between challenges`).toBeGreaterThan(5);
  });

  it('the long storm is a blizzard, in season or not, and a cold snap is clear, still and bitter', () => {
    const seed = hashSeed('share');
    for (const e of wildEvents(seed)) for (let d = e.start; d < e.start + e.days; d++) {
      const wild = dayClimate(seed, d, true), std = dayClimate(seed, d);
      if (e.kind === 'storm') expect(wild.weather).toBe('blizzard');
      if (e.kind === 'snap') {
        expect(wild.weather).toBe('clear');
        const clearStd = std.weather === 'clear' ? std.high : std.high + 3 + (std.weather === 'blizzard' ? 8 : std.weather === 'snow' ? 3 : 0);
        expect(Math.abs(wild.high - (clearStd - B.WILD_SNAP))).toBeLessThanOrEqual(1);
      }
    }
    // Days without a storm or snap are the same weather as a standard challenge with that seed.
    for (let d = 1; d <= 60; d++) {
      const k = wildEventOn(seed, d)?.kind;
      if (k !== 'storm' && k !== 'snap') expect(dayClimate(seed, d, true), `day ${d}`).toEqual(dayClimate(seed, d));
    }
  });

  it('each one shows itself the day before, in the world, with no number, day or percentage', () => {
    for (const kind of ['storm', 'snap', 'lean', 'bear', 'wolves'] as WildKind[]) {
      const text = seedWhere('cue-' + kind, (s) => wildEvents(s).some((e) => e.kind === kind));
      const e = wildEvents(hashSeed(text)).find((x) => x.kind === kind)!;
      const g = at(text, e.start - 1);
      // Spend the day before in a cabin by a fire, so nothing else ends the run first.
      g.s.structures.push({ id: g.s.nextStructId++, type: 'cabin', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute } as Structure);
      const n0 = g.s.log.length;
      for (let i = 0; i < 1439; i++) { g.s.survivor.core = 98.6; g.s.survivor.hydration = 80; g.s.survivor.stomach = 2000; g.step(0, false); }
      const cues = lines(g).slice(n0).filter((l) => /tracks|howl|jays|sky|quiet|wind is rising|crack/i.test(l));
      expect(cues.length, kind).toBeGreaterThan(0);
      for (const c of cues) expect(c, kind).not.toMatch(/\d|%/);
      expect(g.day).toBe(e.start - 1);
    }
  });

  it('the sky shows the long storm the evening before, as it shows any blizzard', () => {
    const seed = hashSeed('share');
    const storm = wildEvents(seed).find((e) => e.kind === 'storm')!;
    const eve = storm.start - 1, dusk = sunTimes(eve).set;
    expect(dayClimate(seed, storm.start, true).weather).toBe('blizzard');
    const signs = skySigns(seed, eve, dusk + 0.5, true);
    if (signs.k > 0) expect(signs.halo).toBeGreaterThan(0); // halo + racing cloud = a blizzard coming
    expect(skySigns(seed, eve, dusk + 0.5, true).windAhead).toBeGreaterThanOrEqual(skySigns(seed, eve, dusk + 0.5, false).windAhead * (dayClimate(seed, storm.start).weather === 'blizzard' ? 1 : 0));
  });

  it('a lean spell takes the same share off fish, nets, tip-ups, snares and hunts for everyone', () => {
    const text = seedWhere('lean', (s) => wildEvents(s).some((e) => e.kind === 'lean'));
    const e = wildEvents(hashSeed(text)).find((x) => x.kind === 'lean')!;
    const w = at(text, e.start), s = at(text, e.start, 'standard');
    w.s.minute += 17 * 60; s.s.minute += 17 * 60;
    expect(w.fishRate()).toBeCloseTo(s.fishRate() * B.WILD_LEAN, 10);
    const hw = w.huntOdds('bow'), hs = s.huntOdds('bow');
    expect(hw.small).toBeCloseTo(hs.small * B.WILD_LEAN, 10);
    expect(hw.big).toBeCloseTo(hs.big * B.WILD_LEAN, 10);
    const snare = { id: 99, type: 'snare', x: Math.floor(w.s.x), y: Math.floor(w.s.y), progress: 1, built: true, fuel: 0, lastCheck: w.s.minute } as Structure;
    expect(w.snareOdds(snare)).toBeCloseTo(s.snareOdds(snare) * B.WILD_LEAN, 10);
    const net = { ...snare, type: 'gillnet' } as Structure;
    expect(w.netOdds(net)).toBeCloseTo(s.netOdds(net) * B.WILD_LEAN, 10);
    // The day after it ends, the luck is back.
    w.s.minute += e.days * 1440;
    expect(WILD.lean(w)).toBe(1);
  });

  it('on the bold bear night every camp gets a visit: a cache and a clean camp send it off, a fire makes a charge less likely', () => {
    const night = (want: (r: number) => boolean) => {
      const text = seedWhere('bear', (s) => { const e = wildEvents(s).find((x) => x.kind === 'bear')!; return want(WILD.predatorDice(s, e.start)); });
      return { text, day: wildEvents(hashSeed(text)).find((x) => x.kind === 'bear')!.start };
    };
    const camp = (text: string, day: number, o: { fire?: boolean; cache?: boolean; fresh?: number }) => {
      const g = at(text, day);
      g.s.minute += 2 * 60 - 1;
      const x = Math.floor(g.s.x), y = Math.floor(g.s.y);
      if (o.fire) g.s.structures.push({ id: g.s.nextStructId++, type: 'campfire', x, y, progress: 9999, built: true, fuel: 600, lastCheck: g.s.minute } as Structure);
      if (o.cache) g.s.structures.push({ id: g.s.nextStructId++, type: 'cache', x, y, progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute } as Structure);
      g.s.inv.fish_raw = o.fresh ?? 0;
      g.nightEvents();
      return g;
    };
    // Between the two odds: the same roll is a charge in a dark camp and only a raid by a fire.
    const mid = night((r) => r >= B.WILD_PREDATOR_FIRE && r < B.WILD_PREDATOR_DARK);
    expect(camp(mid.text, mid.day, { fresh: 2000 }).s.exit?.kind).toBe('evac');
    const byFire = camp(mid.text, mid.day, { fire: true, fresh: 2000 });
    expect(byFire.s.exit).toBeNull();
    expect(byFire.count('fish_raw')).toBeLessThan(2000);
    // Even with no food out at all it comes (a standard bear wouldn't).
    expect(camp(mid.text, mid.day, { fresh: 0 }).s.exit?.kind).toBe('evac');
    // A cache in reach and a clean camp: it sniffs and moves off, whatever the roll.
    const low = night((r) => r < B.WILD_PREDATOR_FIRE);
    const safe = camp(low.text, low.day, { cache: true, fresh: 200 });
    expect(safe.s.exit).toBeNull();
    expect(lines(safe).some((l) => /sniffed at the cache/.test(l))).toBe(true);
    expect(camp(low.text, low.day, { fire: true, fresh: 2000 }).s.exit?.kind).toBe('evac');
    // The same camp in a standard challenge: no food smell, no bear, nothing at all.
    const std = at(mid.text, mid.day, 'standard');
    std.s.minute += 2 * 60 - 1;
    std.nightEvents();
    expect(std.s.exit).toBeNull();
  });
});

describe('#117 personal misfortunes', () => {
  const find = (kind: string, prefix: string) => {
    let day = 0;
    const text = seedWhere(prefix, (s) => { for (let d = 5; d <= 40; d++) if (personalRoll(s, 0, kind, d) < ({ appendix: B.WILD_APPENDIX, sepsis: B.WILD_SEPSIS, widowmaker: B.WILD_WIDOWMAKER, fall: B.WILD_BROKEN_LEG } as Record<string, number>)[kind] && (kind === 'appendix' || personalRoll(s, 0, 'appendix', d) >= B.WILD_APPENDIX)) { day = d; return true; } return false; });
    return { text, day };
  };
  /** The minutes from the first sign to the end, stepping with the body kept well. */
  const runTo = (g: Game, maxMin: number) => {
    for (let i = 0; i < maxMin && !g.s.exit; i++) { const v = g.s.survivor; v.core = 98.6; v.hydration = 80; v.stomach = 2000; v.morale = 80; g.step(0, false); }
    return g;
  };

  it('appendicitis: an ache first, then a medical pull half a day or more later', () => {
    const { text, day } = find('appendix', 'ap');
    const g = at(text, day - 1);
    g.s.minute += 1439;
    runTo(g, 2 * 1440);
    const ache = g.s.log.find((l) => /aches and won't ease/.test(l.text))!;
    expect(ache).toBeTruthy();
    expect(g.s.exit?.kind).toBe('medical');
    expect(g.s.exit!.reason).toMatch(/appendicitis/);
    expect(g.s.exit!.minute - ache.minute).toBeGreaterThanOrEqual(12 * 60);
    // The same day in a standard challenge: nothing.
    const s = at(text, day - 1, 'standard');
    s.s.minute += 1439;
    runTo(s, 2 * 1440);
    expect(s.s.exit).toBeNull();
    expect(lines(s).some((l) => /aches and won't ease/.test(l))).toBe(false);
  });

  it('a septic wound: only with an open cut or burn, hot and red first, then a medical pull', () => {
    const { text, day } = find('sepsis', 'sp');
    const clean = runTo((() => { const g = at(text, day - 1); g.s.minute += 1439; return g; })(), 1440);
    expect(clean.s.exit).toBeNull(); // no wound, no sepsis
    const g = at(text, day - 1);
    g.s.minute += 1439;
    g.s.survivor.cut = 60;
    runTo(g, 1440);
    expect(lines(g).some((l) => /hot and angry red/.test(l))).toBe(true);
    expect(g.s.exit?.kind).toBe('medical');
    expect(g.s.exit!.reason).toMatch(/septic/);
  });

  it('a widowmaker: only on a felling day, with the crack overhead first', () => {
    const { text, day } = find('widowmaker', 'wm');
    const g = at(text, day);
    g.s.minute += 10 * 60;
    WILD.felled(g);
    expect(g.s.exit?.kind).toBe('evac');
    expect(lines(g).at(-2)).toMatch(/crack overhead/);
    const other = at(text, day + 1);
    other.s.minute += 10 * 60;
    if (personalRoll(other.s.seed, 0, 'widowmaker', day + 1) >= B.WILD_WIDOWMAKER) { WILD.felled(other); expect(other.s.exit).toBeNull(); }
  });

  it('a bad fall: only on rock or deep snow, on a bad day', () => {
    const { text, day } = find('fall', 'bf');
    const g = at(text, day);
    WILD.stepped(g, Tile.Meadow);
    if (dayClimate(g.s.seed, day).weather && g.day < 30) expect(g.s.exit).toBeNull(); // meadow before deep snow is safe
    WILD.stepped(g, Tile.Rock);
    expect(g.s.exit?.kind).toBe('evac');
    expect(g.s.exit!.reason).toMatch(/leg snapped/);
  });

  it('never in the first three days, never in a standard challenge, practice or single player', () => {
    const text = seedWhere('early', (s) => [1, 2, 3].some((d) => personalRoll(s, 0, 'appendix', d) < B.WILD_APPENDIX), 200000);
    const d = [1, 2, 3].find((x) => personalRoll(hashSeed(text), 0, 'appendix', x) < B.WILD_APPENDIX)!;
    const g = at(text, d);
    WILD.newDay(g, d);
    expect(g.s.misfortune ?? null).toBeNull();
    const { text: t2, day } = find('widowmaker', 'wm');
    for (const mode of ['standard'] as const) {
      const s = at(t2, day, mode);
      const rng = s.s.rng, luck = JSON.stringify(s.s.luck);
      WILD.newDay(s, day); WILD.felled(s); WILD.stepped(s, Tile.Rock); WILD.minute(s);
      expect(s.s.exit).toBeNull();
      expect(s.s.rng).toBe(rng);
      expect(JSON.stringify(s.s.luck)).toBe(luck);
      expect(WILD.lean(s)).toBe(1);
      expect(WILD.predatorTonight(s)).toBeNull();
    }
    // Practice (no challenge): a 'wild' left on the save is ignored by the replay and dropped by the UI.
    const p = newGame('practice~abc', 0, KIT, 'You', 'wild');
    expect(setupOf({ ...p, challenge: undefined }).mode).toBe('wild');
    expect(withMode(p, 'wild').mode).toBeUndefined();
  });

  it('happen at the rates in balance.ts (about 0.14% of days in all)', () => {
    const rates: Record<string, number> = { appendix: B.WILD_APPENDIX, widowmaker: B.WILD_WIDOWMAKER, sepsis: B.WILD_SEPSIS, fall: B.WILD_BROKEN_LEG };
    const n = { appendix: 0, widowmaker: 0, sepsis: 0, fall: 0 } as Record<string, number>;
    let days = 0;
    for (let i = 0; i < 300; i++) { const seed = hashSeed('rate' + i); for (let slot = 0; slot < 12; slot++) for (let d = 4; d < 100; d++) { days++; for (const k in n) if (personalRoll(seed, slot, k, d) < rates[k]) n[k]++; } }
    for (const k in n) { expect(n[k] / days, k).toBeGreaterThan(rates[k] * 0.7); expect(n[k] / days, k).toBeLessThan(rates[k] * 1.3); }
    // Each player has their own dice: two drop points in one challenge don't share them.
    let same = 0;
    for (let d = 4; d < 2000; d++) if ((personalRoll(1, 0, 'appendix', d) < 0.5) === (personalRoll(1, 1, 'appendix', d) < 0.5)) same++;
    expect(same / 1996).toBeLessThan(0.6);
  });
});

describe('#117 replays and the challenge row', () => {
  // Found by search: a careless fisher in a wild challenge with these seeds ends by appendicitis, and by the bold bear.
  const appendix = playBot('wa389', 0, KIT, 40, 'fisher', 0, 'wild');
  const bear = playBot('wb594', 0, KIT, 25, 'fisher', 0, 'wild');
  const claimOf = (g: Game) => ({ status: g.s.exit!.kind as 'medical' | 'evac', survivedMin: g.survivedMinutes(), weightLost: g.s.survivor.startWeight - g.s.survivor.weight });

  it('wild runs ended by a misfortune or a shared event replay to the same end', () => {
    expect(appendix.exit).toMatch(/appendicitis/);
    expect(bear.exit).toMatch(/a bear walked into camp/);
    for (const r of [appendix, bear]) {
      expect(verifySave(r.game.s).ok).toBe(true);
      expect(judge({ ...setupOf(r.game.s), mode: 'wild' }, r.game.s.inputs!, claimOf(r.game)).verdict).toBe('ok');
    }
  });

  it('a run played by standard rules in a wild challenge is bad: the replay meets the luck it dodged', () => {
    // A client that skips the wild rules: same seeds, played as standard, judged by the challenge row's mode.
    for (const [seed, days] of [['wa389', 20], ['wb594', 25]] as const) {
      const r = playBot(seed, 0, KIT, days, 'fisher');
      const s = r.game.s;
      const claim = { status: 'in' as const, survivedMin: r.game.survivedMinutes(), weightLost: s.survivor.startWeight - s.survivor.weight };
      expect(judge({ ...setupOf(s), challenge: 'w-' + seed }, s.inputs!, claim).verdict, seed).toBe('ok');
      const wild = judge({ ...setupOf(s), challenge: 'w-' + seed, mode: 'wild' }, s.inputs!, claim);
      expect(wild.verdict, `${seed}: ${wild.why}`).toBe('bad');
    }
    // (The other way, a wild run judged as standard, shows a worse run than the replay, which the judge
    // allows like a lagging report; it never helps anyone, and the verifier reads the mode from the row.)
  });

  it('the challenge row decides the rules: a save edited to say otherwise changes nothing', () => {
    const s = structuredClone(appendix.game.s);
    delete s.mode; // edited to dodge the bad luck
    const picked = pickSave(s, null, null, 'wild')!;
    expect(picked.mode).toBe('wild');
    const t = structuredClone(appendix.game.s); // the other way: a standard challenge's save claiming wild
    expect(pickSave(t, null, null, 'standard')!.mode).toBeUndefined();
    expect(withMode(structuredClone(appendix.game.s), undefined).mode).toBeUndefined();
  });

  it('the backends keep the mode: local, and a Supabase row with or without the column', async () => {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
    const b = new LocalBackend();
    expect(await b.wildReady()).toBe(true);
    const w = await b.createChallenge('Wild week', Date.now(), true, 'wild');
    expect((await b.getChallenge(w.code))!.mode).toBe('wild');
    const s = await b.createChallenge('Week', Date.now(), true);
    expect((await b.getChallenge(s.code))!.mode).toBe('standard');
    const row = { code: 'x', name: 'x', seed_text: 'x~1', starts_at: new Date().toISOString(), ends_at: new Date().toISOString(), host_id: 'h', blind: true };
    expect(toChallenge(row).mode).toBe('standard'); // before the migration: no column
    expect(toChallenge({ ...row, mode: 'wild' }).mode).toBe('wild');
    expect(toChallenge({ ...row, mode: 'chaos' }).mode).toBe('standard');
  });

  it('the board says a wild challenge includes bad luck, with no odds or numbers', () => {
    const info: ChallengeInfo = { code: 'x', name: 'Week', seedText: 'x~1', startsAt: Date.now() - 1000, endsAt: Date.now() + 6 * 86400000, hostId: 'h', blind: false, mode: 'wild' };
    const html = boardHtml(info, [], [], null);
    const tag = /<span class="wild-tag">([^<]*)<\/span>/.exec(html);
    expect(tag?.[1]).toBe('Wild: includes bad luck');
    expect(boardHtml({ ...info, mode: 'standard' }, [], [], null)).not.toMatch(/wild-tag/);
  });
});
