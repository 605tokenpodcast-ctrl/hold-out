import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type GameState, type Twist } from '../src/sim/state';
import { dayClimate, darkness, iceState, phaseOf, seasonLead, snowCover } from '../src/sim/climate';
import { validKit, verifySave, judge, setupOf, replay } from '../src/sim/replay';
import { kitSize, KIT_SIZE } from '../src/sim/data';
import { fishRate, huntOdds, snareOdds, netOdds, bearDrawn } from '../src/sim/wildlife';
import { STRATEGY_KITS } from './bot';
import { playExpert } from './expert';
import { STYLE_KITS } from '../src/ui/kits';
import { LocalBackend } from '../src/net/local';
import { toChallenge } from '../src/net/supabase';
import { pickSave, withMode, TWIST_INFO, type ChallengeInfo } from '../src/net/backend';
import { boardHtml } from '../src/ui/online';
import { SIM_VERSION, TWIST_SINCE, SERVED_UNTIL } from '../src/sim/version';
import * as B from '../src/sim/balance';

/**
 * #117 challenge twists (owner approved Dec 15: hard winter, lean year, light pack). The host picks one
 * when making a challenge; it's the same for everyone in it, and only the challenge row decides it.
 */
const ui = Object.values(import.meta.glob('../src/ui/ui.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
const KIT = STRATEGY_KITS.fisher;
const LIGHT = STYLE_KITS[0].light;
/** A run in a challenge at noon of `day`. */
const at = (seedText: string, day: number, twist?: Twist, kit = twist === 'light' ? LIGHT : KIT) => {
  const s = newGame(seedText, 0, kit, 'You', undefined, twist);
  s.challenge = 'c-' + seedText;
  s.minute = START_MINUTE - (START_MINUTE % 1440) + (day - 1) * 1440 + 720;
  s.lastDay = day;
  return new Game(s);
};

describe('#117 challenge twists', () => {
  it('a run with no twist is the standard game: the season is the day, and luck and kit are as ever', () => {
    const g = at('tw-a', 15);
    expect(g.s.twist).toBeUndefined();
    expect('twist' in g.s).toBe(false); // nothing new in a standard save
    expect(g.season).toBe(15);
    expect(g.gameLuck).toBe(1);
    expect(g.sky).toBe('');
    expect(kitSize(undefined)).toBe(KIT_SIZE);
    expect(newGame('x', 0, KIT, 'You', undefined, 'chaos' as Twist).twist).toBeUndefined();
  });

  it('hard winter: the season runs a week early (ice, snow, weather, cold) but the daylight and day count do not', () => {
    expect(B.HARD_LEAD).toBe(7);
    const std = at('tw-b', 16), hard = at('tw-b', 16, 'hard');
    expect(hard.day).toBe(16);
    expect(hard.season).toBe(16 + B.HARD_LEAD);
    expect(std.lakeFrozen()).toBe(false);
    expect(hard.lakeFrozen()).toBe(true); // thin from day 15, a week before everyone else
    expect(iceState(at('tw-b', 20, 'hard').season)).toBe('solid');
    expect(iceState(at('tw-b', 20).season)).toBe('open');
    expect(snowCover(hard.season)).toBeGreaterThan(snowCover(std.season));
    for (const h of [6, 8, 16, 18]) expect(darkness(hard.day, h)).toBe(darkness(std.day, h));
    // The weather and the cold of a week later; same seed, same dice: everyone in the challenge gets the same storms.
    const seed = hard.s.seed;
    let colder = 0, sum = 0;
    for (let d = 1; d <= 60; d++) {
      const h = dayClimate(seed, d, 'h'), s = dayClimate(seed, d);
      expect(h.phase).toBe(phaseOf(d + B.HARD_LEAD));
      expect(dayClimate(seed, d, 'h')).toEqual(h);
      sum += s.high - h.high;
      if (h.high < s.high) colder++;
    }
    expect(sum / 60).toBeGreaterThan(5); // about 9°F colder on average over the season
    expect(colder).toBeGreaterThan(40);
    expect(seasonLead('wh')).toBe(B.HARD_LEAD);
    expect(seasonLead(true)).toBe(0);
    expect(hard.climate).toEqual(dayClimate(seed, 16, 'h'));
  });

  it('hard winter: the word of first snow, thin ice and solid ice comes the morning each begins, not a week after', () => {
    for (const twist of [undefined, 'hard'] as const) {
      const g = at('tw-words', 1, twist), said: Record<string, number> = {}, first = (is: (season: number) => boolean) => { for (let d = 1; ; d++) if (is(g.seasonOf(d))) return d; };
      g.onLog = (e) => { for (const w of ['first snow is in the air', 'Skim ice', 'thin and dangerous', 'thick enough to walk on', 'Deep winter has arrived']) if (e.text.includes(w)) said[w] = g.day; };
      for (let d = 2; d <= 40; d++) { g.s.minute = (d - 1) * 1440; g.newDay(d); }
      expect(said).toEqual({
        'first snow is in the air': first((s) => phaseOf(s) === 'First freeze'), 'Skim ice': first((s) => iceState(s + 3) === 'thin'), 'thin and dangerous': first((s) => iceState(s) === 'thin'),
        'thick enough to walk on': first((s) => iceState(s) === 'solid'), 'Deep winter has arrived': first((s) => phaseOf(s) === 'Deep winter'),
      });
      expect(said['thin and dangerous']).toBe(twist ? 15 : 22);
    }
  });

  it('hard winter: the bear dens and the wolves come to a kill a week early', () => {
    const std = at('tw-c', 20), hard = at('tw-c', 20, 'hard');
    for (const g of [std, hard]) { g.s.inv.fish_raw = 3000; }
    expect(bearDrawn(std)).toBe(true);
    expect(bearDrawn(hard)).toBe(false); // season day 27: denned up
  });

  it('lean year: hunts, snares, the beaver and the moose call land LEAN_YEAR as often; fish and nets do not change', () => {
    const kit = STRATEGY_KITS.hunter;
    const std = at('tw-d', 6, undefined, kit), lean = at('tw-d', 6, 'lean', kit);
    expect(lean.gameLuck).toBe(B.LEAN_YEAR);
    const a = huntOdds(std), b = huntOdds(lean);
    expect(b.big).toBeCloseTo(a.big * B.LEAN_YEAR, 10);
    expect(b.small).toBeCloseTo(a.small * B.LEAN_YEAR, 10);
    const snare = { id: 1, type: 'snare', x: std.tx, y: std.ty, built: true, lastCheck: 0 } as unknown as Parameters<typeof snareOdds>[1];
    expect(snareOdds(lean, snare)).toBeCloseTo(snareOdds(std, snare) * B.LEAN_YEAR, 10);
    expect(fishRate(lean)).toBe(fishRate(std));
    const net = { id: 2, type: 'gillnet', x: std.tx, y: std.ty, built: true, lastCheck: 0 } as unknown as Parameters<typeof netOdds>[1];
    expect(netOdds(lean, net)).toBe(netOdds(std, net));
    const country = Object.values(import.meta.glob('../src/sim/country.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
    expect(country.match(/g\.gameLuck/g)?.length).toBe(3); // the moose call, the beaver wire and the beaver shot
  });

  it('light pack: 7 kit items, only in a light-pack challenge', () => {
    expect(B.LIGHT_KIT_SIZE).toBe(7);
    expect(kitSize('light')).toBe(7);
    expect(validKit(LIGHT, 'light')).toBe(true);
    expect(validKit(KIT, 'light')).toBe(false);
    expect(validKit(LIGHT)).toBe(false);
    expect(validKit([...LIGHT.slice(0, 6), LIGHT[0]], 'light')).toBe(false); // distinct items
    // A light run replays; the same seven items in a challenge without the twist don't.
    const g = at('tw-e', 1, 'light');
    g.s.minute = START_MINUTE; g.s.lastDay = 1; g.s.inputs = [['v', SIM_VERSION]];
    g.realTick(30, false);
    expect(verifySave(g.s).ok).toBe(true);
    expect(replay({ ...setupOf(g.s), twist: undefined }, g.s.inputs!).failedAt).toBe(0);
  });

  it('the challenge row decides the twist, never the save; practice runs have none', () => {
    const s = at('tw-f', 3, 'hard').s;
    const edited = structuredClone(s); delete edited.twist; // edited to dodge the hard winter
    expect(pickSave(edited, null, null, 'standard', 'hard')!.twist).toBe('hard');
    expect(pickSave(structuredClone(s), null, null, 'standard')!.twist).toBeUndefined();
    expect(withMode(structuredClone(s), 'standard', 'lean')!.twist).toBe('lean');
    const practice = structuredClone(s) as GameState; delete practice.challenge;
    expect(withMode(practice, undefined, 'hard')!.twist).toBeUndefined();
    expect(setupOf(s).twist).toBe('hard');
    expect(setupOf(at('tw-f', 3).s)).not.toHaveProperty('twist');
  });

  it('a twist challenge\'s run on rules from before twists is judged bad', () => {
    expect(TWIST_SINCE).toBe(21);
    expect(SERVED_UNTIL[20]).toBeGreaterThan(Date.parse('2026-12-16T00:00:00Z'));
    const g = at('tw-g', 1, 'hard');
    const claim = { status: 'in', survivedMin: 0, weightLost: 0 };
    const v = judge({ ...setupOf(g.s), opened: Date.now() }, [['v', 20]], claim);
    expect(v.verdict).toBe('bad');
    expect(v.why).toMatch(/twists began/);
    expect(judge({ ...setupOf(at('tw-g', 1).s), opened: Date.parse('2026-12-15T23:00:00Z') }, [['v', 20]], claim).verdict).toBe('old');
  });

  it('a careful player\'s hard-winter and lean-year runs replay exactly', () => {
    for (const twist of ['hard', 'lean'] as Twist[]) {
      const r = playExpert('charlie', 2, STRATEGY_KITS.trapper, 30, 'trapper', 'best', twist);
      expect(r.game.s.twist).toBe(twist);
      expect(verifySave(r.game.s).ok, twist).toBe(true);
    }
  }, 120_000);

  it('the backends keep the twist: local checks a light kit, and a Supabase row reads the same', async () => {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
    const b = new LocalBackend();
    const light = await b.createChallenge('Light week', Date.now(), true, 'standard', 'light');
    expect((await b.getChallenge(light.code))!.twist).toBe('light');
    await b.join(light.code, 'Ann');
    await expect(b.sendInputs(light.code, 0, [['v', SIM_VERSION]], KIT)).rejects.toThrow('Bad kit');
    await b.sendInputs(light.code, 0, [['v', SIM_VERSION]], LIGHT);
    const plain = await b.createChallenge('Week', Date.now(), true);
    expect((await b.getChallenge(plain.code))!.twist).toBeUndefined();
    await b.join(plain.code, 'Ann');
    await expect(b.sendInputs(plain.code, 0, [['v', SIM_VERSION]], LIGHT)).rejects.toThrow('Bad kit');
    const row = { code: 'x', name: 'x', seed_text: 'x~1', starts_at: new Date().toISOString(), ends_at: new Date().toISOString(), host_id: 'h', blind: true };
    expect(toChallenge({ ...row, twist: 'none' }).twist).toBeUndefined();
    expect(toChallenge({ ...row, twist: 'hard' }).twist).toBe('hard');
    expect(toChallenge({ ...row, twist: 'late' }).twist).toBeUndefined(); // not built
  });

  it('the board names the twist and says what it does, in words', () => {
    const info: ChallengeInfo = { code: 'x', name: 'Week', seedText: 'x~1', startsAt: Date.now() - 1000, endsAt: Date.now() + 6 * 86400000, hostId: 'h', blind: false, mode: 'standard', twist: 'lean' };
    const html = boardHtml(info, [], [], null);
    expect(/<span class="twist-tag">([^<]*)<\/span>/.exec(html)?.[1]).toBe('Lean year');
    expect(html).toContain(TWIST_INFO.lean.what);
    expect(boardHtml({ ...info, twist: undefined }, [], [], null)).not.toMatch(/twist/);
    for (const w of Object.values(TWIST_INFO)) expect(w.what.replace(/\b7\b|\b10\b/g, '')).not.toMatch(/\d/);
  });

  it('the kit screen packs 7 for a light pack, with 7-item versions of every recommended kit', () => {
    expect(ui).toMatch(/kitSize\(online\?\.info\.twist\)/);
    expect(ui).toMatch(/light \? k\.light : k\.items/);
    const ids = new Set(STYLE_KITS.map((k) => k.light.slice().sort().join(',')));
    expect(ids.size).toBe(STYLE_KITS.length);
    for (const k of STYLE_KITS) {
      expect(validKit(k.light, 'light'), k.id).toBe(true);
      for (const id of k.light) expect(k.items, `${k.id}: ${id}`).toContain(id); // a lighter version of the same kit
    }
    expect(ui).toMatch(/id="ctwist">/); // the create screen offers them
  });
});
