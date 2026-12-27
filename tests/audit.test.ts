import { describe, it, expect, afterEach } from 'vitest';
import { playBot, STRATEGY_KITS } from './bot';
import { verifySave } from '../src/sim/replay';
import { Game } from '../src/sim/game';
import { newGame, hashSeed, START_MINUTE } from '../src/sim/state';
import { wildEvents } from '../src/sim/wild-days';
import * as WILD from '../src/sim/wild';
import * as B from '../src/sim/balance';
import { KIT } from '../src/sim/data';
import { remedyWait } from '../src/sim/medical';
import { bearDrawn } from '../src/sim/wildlife';

/**
 * Full code audit (Dec 15): things the game said that the code didn't do. Replays match an action by
 * its label text, so a label must read the same on every device; #84 labels and "not yet" reasons
 * carry no hours; the harmonica's promise holds for the wild bear; a bear never claims food you didn't have.
 */
const plain = Number.prototype.toLocaleString;
/** Pretend this device is set to German: 1234 reads "1.234" unless a locale is asked for. */
function german() {
  Number.prototype.toLocaleString = function (this: number, locales?: Intl.LocalesArgument, options?: Intl.NumberFormatOptions) {
    return plain.call(this, locales ?? 'de-DE', options);
  };
}
afterEach(() => { Number.prototype.toLocaleString = plain; });

describe('audit: labels are the same on every device', () => {
  it('the German check really changes the default', () => {
    german();
    expect((1234).toLocaleString()).toBe('1.234');
    expect((1234).toLocaleString('en-US')).toBe('1,234');
  });

  it('cook, smoke, salt and haul labels use the same thousands commas everywhere', () => {
    german();
    const g = new Game(newGame('audit-labels', 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'salt', 'trailmix']));
    g.s.inv.fish_raw = 1500; g.s.inv.meat_raw = 900; g.s.inv.log = 5; g.s.inv.stick = 5;
    g.s.structures.push({ id: 7, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 300, lastCheck: 0 } as never);
    g.s.structures.push({ id: 8, type: 'rack', x: g.tx, y: g.ty, progress: 60, built: true, lastCheck: 0 } as never);
    g.s.carcass = { x: g.tx, y: g.ty, kcal: 12000, kind: 'deer' };
    const labels = [...g.actionsHere(), ...g.craftOptions()].map((a) => a.label);
    const numbered = labels.filter((l) => /\d[.,]\d{3}\b/.test(l));
    expect(numbered.length, labels.join('\n')).toBeGreaterThanOrEqual(3);
    for (const l of numbered) expect(l, l).not.toMatch(/\d\.\d{3}\b/);
    expect(labels.join('\n')).toContain('12,000 cal left');
  });

  it('a run played on a German phone checks out on an English one', () => {
    german();
    const r = playBot('audit-locale', 3, STRATEGY_KITS.hunter, 30, 'hunter');
    Number.prototype.toLocaleString = plain;
    const s = r.game.s;
    // The run must have used a label with a four-figure number for this to prove anything.
    const big = s.inputs!.filter((i) => i[0] === 'a' && /\d[.,]\d{3}/.test(String(i[2])));
    expect(big.length).toBeGreaterThan(0);
    expect(verifySave(s).ok).toBe(true);
  }, 60_000);
});

describe('audit: no hours in a label or a "not yet"', () => {
  it('the tip-up says how long ago it was set in words', () => {
    const g = new Game(newGame('audit-tip', 0, STRATEGY_KITS.fisher));
    const st = { id: 9, type: 'tipup', x: g.tx, y: g.ty, progress: 10, built: true, lastCheck: 0, biteAt: null } as never as Parameters<Game['tipupActions']>[0];
    const seen = new Set<string>();
    for (const ago of [10, 70, 200, 500, 1000, 3000]) {
      st.lastCheck = g.s.minute - ago;
      const label = g.tipupActions(st)[0].label;
      expect(label, label).not.toMatch(/\d/);
      seen.add(label);
    }
    expect(seen.size).toBe(5); // just set, an hour or two, a few hours, half a day, a day or more
  });

  it('snares, nets and field remedies say "too soon" without a count of hours', () => {
    const g = new Game(newGame('audit-wait', 0, STRATEGY_KITS.trapper));
    const snare = { id: 9, type: 'snare', x: g.tx, y: g.ty, progress: 10, built: true, lastCheck: g.s.minute - 30 } as never as Parameters<Game['snareActions']>[0];
    const why = g.snareActions(snare).find((a) => a.id === 'check')!.disabled!;
    expect(why).toMatch(/^Too soon/);
    expect(why).not.toMatch(/\d/);
    const net = { id: 10, type: 'net', x: g.tx, y: g.ty, progress: 10, built: true, lastCheck: g.s.minute - 30 } as never as Parameters<Game['netActions']>[0];
    expect(g.netActions(net).find((a) => a.id === 'check')!.disabled).not.toMatch(/\d/);
    (g.s.remedyAt ??= {}).tea = g.s.minute - 60;
    const r = remedyWait(g, 'tea')!;
    expect(r).toMatch(/twice a day/);
    expect(r).not.toMatch(/\d/);
  });
});

describe('audit: the harmonica keeps a bear off, the wild one too', () => {
  const seedWhere = (prefix: string, want: (seed: number) => boolean) => {
    for (let i = 0; i < 20000; i++) if (want(hashSeed(prefix + i))) return prefix + i;
    throw new Error('no seed');
  };
  /** A wild camp, no fire, on a bold-bear night whose shared roll charges in the dark. */
  const bearNight = (music: boolean, kind: 'bear' | 'wolves' = 'bear') => {
    const text = seedWhere('aud-' + kind, (sd) => { const e = wildEvents(sd).find((x) => x.kind === kind); return !!e && WILD.predatorDice(sd, e.start) < B.WILD_PREDATOR_DARK; });
    const day = wildEvents(hashSeed(text)).find((x) => x.kind === kind)!.start;
    const s = newGame(text, 0, STRATEGY_KITS.fisher, 'You', 'wild');
    s.challenge = 'c-' + text;
    s.minute = START_MINUTE - (START_MINUTE % 1440) + (day - 1) * 1440 + 2 * 60 - 1;
    s.lastDay = day;
    const g = new Game(s);
    g.s.inv.fish_raw = 2000;
    g.s.carcass = null;
    if (music) g.s.musicAt = g.s.minute - 5 * 60; // played at nine last night
    const n0 = g.s.log.length;
    g.nightEvents();
    return { g, said: g.s.log.slice(n0).map((l) => l.text) };
  };

  it('without music the bold bear charges a dark camp; after an evening of music it stays out', () => {
    expect(bearNight(false).g.s.exit?.kind).toBe('evac');
    const calm = bearNight(true);
    expect(calm.g.s.exit).toBeNull();
    expect(calm.g.s.inv.fish_raw).toBe(2000);
    expect(calm.said.join(' ')).toMatch(/music/);
  });

  it('wolves don\'t care about the music', () => {
    expect(bearNight(true, 'wolves').g.s.exit?.kind).toBe('evac');
  });

  it('the harmonica only promises a quiet night when it will still be heard at night', () => {
    const kit = [...STRATEGY_KITS.fisher.slice(0, 9), 'harmonica'];
    expect(KIT.find((k) => k.id === 'harmonica')!.pro).toMatch(/evening/);
    const said = (hour: number) => {
      const g = new Game(newGame('audit-harp', 0, kit));
      g.s.minute = 4 * 1440 + hour * 60;
      g.s.lastDay = g.day;
      g.s.structures.push({ id: 7, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 600, lastCheck: g.s.minute } as never);
      const a = g.actionsHere().find((x) => x.id === 'harmonica')!;
      const n0 = g.s.log.length;
      a.run();
      return { line: g.s.log.slice(n0).map((l) => l.text).join(' '), drawn: g.s.musicAt !== undefined && (120 + 1440 - (g.s.minute % 1440)) % 1440 < B.MUSIC_BEAR_MIN };
    };
    const evening = said(20), morning = said(8);
    expect(evening.drawn).toBe(true);
    expect(evening.line).toMatch(/No bear will come near camp tonight/);
    expect(morning.drawn).toBe(false);
    expect(morning.line).not.toMatch(/tonight/);
    expect(morning.line).toMatch(/Played in the evening/);
  });
});

describe('audit: the standard bear never claims food you didn\'t have', () => {
  it('drawn by a kill near camp, it frightens you but takes nothing and says so', () => {
    let found = 0;
    for (let i = 0; i < 400 && found < 3; i++) {
      const s = newGame('aud-kill' + i, 0, STRATEGY_KITS.hunter);
      s.minute = 9 * 1440 + 2 * 60 - 1;
      s.lastDay = 10;
      const g = new Game(s);
      for (const k of ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'fat']) g.s.inv[k] = 0;
      g.s.inv.meat_salted = 3000;
      g.s.carcass = { x: g.tx + 3, y: g.ty, kcal: 9000, kind: 'deer' };
      g.s.structures.push({ id: 7, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 600, lastCheck: g.s.minute } as never);
      expect(bearDrawn(g)).toBe(true);
      const m0 = g.s.survivor.morale, n0 = g.s.log.length;
      g.nightEvents();
      const said = g.s.log.slice(n0).map((l) => l.text).filter((t) => /bear/i.test(t));
      if (!said.length) continue;
      found++;
      expect(g.s.exit).toBeNull();
      expect(m0 - g.s.survivor.morale).toBeGreaterThanOrEqual(15);
      expect(g.s.inv.meat_salted).toBe(3000);
      for (const l of said) expect(l, l).not.toMatch(/got most|your fresh food/);
      expect(said.join(' ')).toMatch(/deer/);
    }
    expect(found).toBeGreaterThan(0);
  });
});
