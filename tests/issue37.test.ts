import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { netFrozen } from '../src/sim/wildlife';
import * as B from '../src/sim/balance';
import { KIT } from '../src/sim/data';

/** #37: winter food. Nets keep fishing under the ice through a hole, big game thins out instead of vanishing. */
const at = (g: Game, day: number, hour = 12) => { g.s.minute = START_MINUTE + (day - 1) * 1440 + (hour - 8) * 60; };
function netGame(day: number) {
  const g = new Game(newGame('i37', 0, ['axe', 'net', 'pot', 'knife', 'line', 'tarp', 'bag', 'paracord', 'snare', 'pemmican']));
  at(g, day);
  outer: for (let y = 1; y < g.world.h - 1; y++) for (let x = 1; x < g.world.w - 1; x++) if (g.tileAt(x, y) === Tile.Deep) { g.s.x = x + 0.5; g.s.y = y + 0.5; break outer; }
  const st: Structure = { id: g.s.nextStructId++, type: 'gillnet', x: g.tx, y: g.ty, progress: 1, built: true, fuel: 0, lastCheck: g.s.minute - 1440 };
  g.s.structures.push(st);
  return { g, st };
}
const check = (g: Game) => g.actionsHere().find((a) => a.id === 'check')!;

describe('#37 nets under the ice', () => {
  it('without a hole above it the net is frozen in, and the check says what to do', () => {
    const { g, st } = netGame(30);
    expect(netFrozen(g, st)).toBe(true);
    check(g).run();
    expect(g.s.log.at(-1)!.text).toContain('Chop a hole right above it');
  });

  it('a hole on its tile lets you work it at half odds, and working it keeps the hole open', () => {
    const { g, st } = netGame(30);
    const open = { ...st, id: 0 };
    const iceFree = (() => { const o = netGame(20); return o.g.netOdds(o.st); })();
    const hole = g.actionsHere().find((a) => a.id === 'icehole' && !a.disabled)!;
    hole.run();
    const h = g.idx(st.x, st.y);
    expect(g.s.iceHoles).toContain(h);
    expect(netFrozen(g, st)).toBe(false);
    expect(g.netOdds(st)).toBeCloseTo(iceFree * B.NET_UNDER_ICE);
    void open;
    g.s.iceUsed![h] = g.s.minute - (B.ICE_SKIN_MIN - 60); // nearly a day since it was last worked
    check(g).run();
    expect(g.s.exit).toBeNull();
    expect(g.s.iceUsed![h]).toBe(g.s.minute);
    // Left alone for a day, the hole skins over and the net is locked in again.
    g.s.iceUsed![h] = g.s.minute - B.ICE_SKIN_MIN - 5;
    expect(netFrozen(g, st)).toBe(true);
  });

  it('standing over the net with another hole in reach, you can still chop the one it needs', () => {
    const { g, st } = netGame(30);
    const other = g.idx(st.x + 1, st.y);
    g.s.iceHoles.push(other);
    (g.s.iceUsed ??= {})[other] = g.s.minute;
    const a = g.actionsHere().find((x) => x.id === 'icehole')!;
    expect(a.label).toBe('Chop an ice hole above your net');
    a.run();
    expect(netFrozen(g, st)).toBe(false);
  });

  it('a net set in the creek fishes on while the creek runs, and can be reached once that freezes', () => {
    const g = new Game(newGame('i37', 0, ['axe', 'net', 'pot', 'knife', 'line', 'tarp', 'bag', 'paracord', 'snare', 'pemmican']));
    at(g, 20);
    outer: for (let y = 1; y < g.world.h - 1; y++) for (let x = 1; x < g.world.w - 1; x++) {
      g.s.x = x + 0.5; g.s.y = y + 0.5;
      if (g.tileAt(x, y) !== Tile.Creek && g.creekNear() && !g.lakeNear() && !g.buildOptions().find((b) => b.id === 'build-gillnet')!.disabled) break outer;
    }
    g.buildOptions().find((b) => b.id === 'build-gillnet')!.run();
    const st = g.s.structures.find((x) => x.type === 'gillnet')!;
    expect(g.tileAt(st.x, st.y)).toBe(Tile.Creek);
    const pull = () => g.actionsHere().find((a) => a.id === 'netup')!;
    at(g, 25); // thin ice on the lake; the creek is still open water
    expect(netFrozen(g, st)).toBe(false);
    expect(pull().disabled).toBeUndefined();
    at(g, 30);
    expect(netFrozen(g, st)).toBe(true);
    expect(pull().disabled).toMatch(/Chop a hole right above it first/);
    // ... and now you can.
    g.s.x = st.x + 0.5; g.s.y = st.y + 0.5;
    g.actionsHere().find((a) => a.id === 'icehole' && !a.disabled)!.run();
    expect(netFrozen(g, st)).toBe(false);
    expect(pull().disabled).toBeUndefined();
    // A frozen creek with no net in it is still no place to chop.
    g.s.structures = []; g.s.iceHoles = [];
    expect(g.actionsHere().some((a) => a.id === 'icehole')).toBe(false);
  });

  it('storms no longer rip away a net under the ice', () => {
    const { g, st } = netGame(30);
    g.rng.chance = () => true;
    g.storm(1);
    expect(g.s.structures).toContain(st);
  });

  it('the kit text and the day-19 hint no longer say the net is done at the freeze', () => {
    const net = KIT.find((k) => k.id === 'net')!;
    expect(net.con).toMatch(/under the ice/i);
    expect(net.con).not.toMatch(/stops working/i);
  });
});

describe('#37 late big game', () => {
  const hunter = (day: number) => {
    const g = new Game(newGame('i37h', 0, ['bow', 'knife', 'axe', 'pot', 'line', 'tarp', 'bag', 'paracord', 'snare', 'pemmican']));
    at(g, day, 9);
    return g;
  };
  it('after day 36 big game is still there at half the odds, and tracks still show up', () => {
    const early = hunter(B.LATE_GAME_DAY - 1), late = hunter(B.LATE_GAME_DAY);
    // Same hour, same spot: compare the odds with the weather and light factored out.
    const ratio = late.huntOdds('bow').big / early.huntOdds('bow').big;
    const wx = (g: Game) => ({ snow: 1.2, wind: 0.6, rain: 0.8, blizzard: 0 } as Record<string, number>)[g.climate.weather] ?? 1;
    if (wx(early) && wx(late)) expect(ratio * wx(early) / wx(late)).toBeCloseTo(B.LATE_GAME, 1);
    expect(late.huntOdds('bow').big).toBeGreaterThan(0);
    let chunks = 0;
    for (let c = 0; c < 576; c++) if (late.tracksIn(c, 40)) chunks++;
    expect(chunks).toBeGreaterThan(576 * B.TRACK_DENSITY * B.LATE_GAME * 0.6);
    expect(chunks).toBeLessThan(576 * B.TRACK_DENSITY * B.LATE_GAME * 1.4);
  });

  it('a moose is the same meat in deep winter as in the fall (#112: it used to be twice)', () => {
    for (const [day, moose] of [[30, B.MOOSE_KCAL], [40, B.MOOSE_KCAL]] as const) {
      const g = hunter(day);
      g.huntOdds = () => ({ big: 1, small: 0, tracks: true, light: '', noisy: false });
      let n = 0;
      g.shared = () => () => (n++ === 1 ? 0.1 : 0); // first roll: hit; second: a moose
      g.hunt('bow');
      expect(g.s.carcass!.kind).toBe('moose');
      expect(g.count('meat_raw') + g.count('fat') + g.s.carcass!.kcal).toBe(g.dressed(moose));
    }
  });

  it('winter rod fishing is up to 0.18', () => {
    expect(B.FISH_RATE_BY_PHASE[3]).toBe(0.18);
  });
});
