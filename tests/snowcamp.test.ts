import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { snowCover, darkness } from '../src/sim/climate';
import * as QZ from '../src/sim/quinzhee';
import * as CARVE from '../src/sim/carving';
import * as B from '../src/sim/balance';
import { structKey } from '../src/game/struct-look';

/**
 * Snow shelter and long evenings (owner's picks, Dec 15): #13 the quinzhee, #89 carving, #90 the camp companion.
 */
const KIT10 = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag'];
const at = (day: number, hour: number) => START_MINUTE - 8 * 60 + (day - 1) * 1440 + hour * 60;
const game = (seed: string, kit = KIT10) => new Game(newGame(seed, 0, kit));
const lines = (g: Game) => g.s.log.map((e) => e.text);
const build = (g: Game, id: string) => g.buildOptions().find((b) => b.id === 'build-' + id)!;
const here = (g: Game) => g.s.structures.find((s) => s.type === 'quinzhee')!;
const work = (g: Game) => g.structureActions(here(g)).find((a) => a.id === 'work')!;
/** A day in deep winter, settled first, standing on dry land. */
const winter = (g: Game, day = 35, hour = 10) => { g.s.minute = at(day, hour); g.advance(1, 1); };
const placed = (g: Game, type: string, extra: Partial<Structure> = {}) => {
  const st = { id: g.s.nextStructId++, type, x: g.tx, y: g.ty, progress: 9999, built: true, fuel: 600, lastCheck: g.s.minute, ...extra } as Structure;
  g.s.structures.push(st); return st;
};

describe('#13 the quinzhee', () => {
  it('needs deep snow', () => {
    const g = game('qz-a');
    g.s.minute = at(12, 10); g.advance(1, 1);
    expect(build(g, 'quinzhee').disabled).toBe('Needs deep snow');
    winter(g);
    expect(snowCover(g.day)).toBeGreaterThanOrEqual(B.QUINZHEE_SNOW);
    expect(build(g, 'quinzhee').disabled).toBeFalsy();
  });

  it('heap it, let it settle, then hollow it out', () => {
    const g = game('qz-b');
    winter(g);
    const t0 = g.s.minute;
    build(g, 'quinzhee').run();
    expect(g.s.minute - t0).toBe(g.dur(B.QUINZHEE_HEAP));
    const q = here(g);
    expect(q.built).toBe(false);
    expect(q.settleAt).toBe(g.s.minute + B.QUINZHEE_SETTLE);
    expect(lines(g).some((t) => /settle and harden/.test(t))).toBe(true);
    expect(work(g).label).toBe('Hollow out the quinzhee (50% done)');
    expect(work(g).disabled).toMatch(/^The snow is still settling\. Dig it out (soon|in a few hours)$/);
    g.advance(B.QUINZHEE_SETTLE, 1);
    expect(work(g).disabled).toBeFalsy();
    work(g).run();
    expect(q.built).toBe(true);
    expect(g.shelterHere()?.type).toBe('quinzhee');
  });

  it('a shovel moves the snow quicker', () => {
    const plain = game('qz-c'), shovel = game('qz-c', ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'shovel', 'tarp', 'paracord', 'bag']);
    for (const g of [plain, shovel]) winter(g);
    expect(build(shovel, 'quinzhee').minutes).toBe(shovel.dur(B.QUINZHEE_HEAP * B.QUINZHEE_SHOVEL));
    expect(build(shovel, 'quinzhee').minutes).toBeLessThan(build(plain, 'quinzhee').minutes);
  });

  it('near freezing inside on body heat, however cold; no draft; no fire inside', () => {
    const g = game('qz-d');
    winter(g, 40, 3);
    const q = placed(g, 'quinzhee', { vented: true });
    expect(g.shelterWarmth(q)).toBe(Math.max(B.QUINZHEE_MIN_WARMTH, Math.round(B.QUINZHEE_INSIDE - g.air)));
    const f = g.feelsLike(true);
    expect(f.parts.some((p) => p.startsWith('draft'))).toBe(false);
    // The air itself inside: about 26 °F on the coldest night; in mild weather no better than a debris hut.
    expect(g.air + g.shelterWarmth(q)).toBeGreaterThanOrEqual(B.QUINZHEE_INSIDE - 0.5);
    // A fire can't go in it, and one outside the door doesn't warm you asleep in it.
    g.s.inv.stick = 5; g.s.inv.bark = 1;
    // Owner, Dec 16: from in it, the fire goes just outside the door instead (it used to be refused here).
    const b = build(g, 'campfire');
    expect(b.disabled).toBeUndefined();
    expect(b.label).toMatch(/^Campfire outside your quinzhee/);
    expect(QZ.fireBlocker(g)).toBe('A fire would melt the quinzhee'); // on the quinzhee's own tile it still can't go
    const before = g.feelsLike(true).temp;
    g.s.structures.push({ id: g.s.nextStructId++, type: 'campfire', x: g.tx + 1, y: g.ty, progress: 99, built: true, fuel: 600, lastCheck: g.s.minute } as Structure);
    expect(g.feelsLike(true).temp).toBe(before);
    expect(g.feelsLike(false).temp).toBeGreaterThan(g.feelsLike(true).temp - 40); // awake at the door, the fire still warms you
    expect(g.coverAt(g.tx + 1, g.ty)).toBeNull();
  });

  it('sleep in it without an air hole and wake with a pounding head; a snowy day drifts the hole shut', () => {
    const g = game('qz-e');
    winter(g, 40, 21);
    const q = placed(g, 'quinzhee');
    expect(g.structureActions(q).map((a) => a.id)).toContain('vent');
    expect(g.structureActions(q).map((a) => a.id)).not.toContain('lash');
    const m0 = g.s.survivor.morale;
    g.sleepAction().run();
    expect(lines(g).some((t) => /pounding head/.test(t))).toBe(true);
    expect(g.s.survivor.morale).toBeLessThan(m0);
    g.s.inv.stick = 1;
    g.structureActions(q).find((a) => a.id === 'vent')!.run();
    expect(q.vented).toBe(true);
    QZ.newDay(g, 'clear');
    expect(q.vented).toBe(true);
    QZ.newDay(g, 'snow');
    expect(q.vented).toBe(false);
    expect(lines(g).some((t) => /drifted over the quinzhee's air hole/.test(t))).toBe(true);
  });

  it('looks: a growing heap, then the dome with its doorway (and the air hole once poked)', () => {
    const q = { id: 1, type: 'quinzhee', x: 0, y: 0, progress: 60, built: false, fuel: 0, lastCheck: 0 } as Structure;
    expect(structKey(q, 1, false)).toBe('quinzhee_stage0');
    q.progress = 150; expect(structKey(q, 1, false)).toBe('quinzhee_stage1');
    q.progress = 250; expect(structKey(q, 1, false)).toBe('quinzhee_stage2');
    q.built = true; expect(structKey(q, 1, false)).toBe('quinzhee');
    q.vented = true; expect(structKey(q, 1, false)).toBe('quinzhee_vent');
  });

  it('not out on the lake', () => {
    const g = game('qz-f');
    winter(g);
    for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) if (g.tileAt(x, y) === Tile.Water) { g.s.x = x + 0.5; g.s.y = y + 0.5; y = g.world.h; break; }
    expect(build(g, 'quinzhee').disabled).toBe('Can\'t build on the ice');
  });
});

describe('#89 carving on long evenings', () => {
  const evening = (g: Game, day: number) => { g.s.minute = at(day, 18); g.advance(1, 1); };

  it('with a blade and a stick, by the fire in the evening, once a day', () => {
    const g = game('carve-a');
    placed(g, 'campfire');
    g.s.inv.stick = 10;
    g.s.minute = at(3, 12); g.advance(1, 1);
    expect(CARVE.carveAction(g)).toEqual([]); // not in the middle of the day
    evening(g, 3);
    const a = CARVE.carveAction(g)[0];
    expect(a.label).toBe('Whittle a little figure by the fire (evening 1 of 2)');
    const m0 = g.s.survivor.morale;
    a.run();
    expect(g.s.survivor.morale).toBeGreaterThan(m0);
    expect(g.count('stick')).toBe(9);
    expect(CARVE.carveAction(g)[0].disabled).toBe('You\'ve carved this evening already');
    expect(game('carve-b', ['axe', 'saw', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'cards']).actionsHere().some((x) => x.id === 'carve')).toBe(false);
  });

  it('too dark without the fire or the lamp', () => {
    const g = game('carve-c');
    placed(g, 'debris');
    g.s.inv.stick = 3;
    let h = 18; while (darkness(3, h) <= 0.5) h++;
    g.s.minute = at(3, h); g.advance(1, 1);
    expect(CARVE.carveAction(g)[0].disabled).toMatch(/Too dark/);
  });

  it('evening by evening: a figure, a spoon, a cup and game pieces; it counts as company at night', () => {
    const g = game('carve-d');
    placed(g, 'campfire', { fuel: 99999 });
    g.s.inv.stick = 30;
    for (let d = 2; d < 16; d++) { evening(g, d); CARVE.carveAction(g)[0].run(); }
    expect(g.s.carved).toEqual(['figure', 'spoon', 'cup', 'pieces']);
    evening(g, 16);
    expect(CARVE.carveAction(g)[0].label).toBe('Whittle by the fire');
    expect(lines(g).some((t) => /little wooden figure/.test(t))).toBe(true);
    expect(CARVE.COMPANY).toContain('carve');
  });
});

describe('#90 the camp companion', () => {
  it('once the figure is done, isolation wears less and you can talk the day over with it', () => {
    const alone = game('comp-a'), withIt = game('comp-a');
    for (const g of [alone, withIt]) { placed(g, 'campfire', { fuel: 99999 }); g.s.minute = at(14, 10); g.advance(1, 1); g.s.survivor.morale = 60; }
    withIt.s.carved = ['figure'];
    for (const g of [alone, withIt]) g.advance(240, 1.2);
    expect(withIt.s.survivor.morale).toBeGreaterThan(alone.s.survivor.morale);
    expect(CARVE.talkAction(alone)).toEqual([]);
    withIt.s.minute = at(14, 18); withIt.advance(1, 1);
    const t = CARVE.talkAction(withIt)[0];
    expect(t.label).toBe('Talk the day over with your little wooden figure');
    t.run();
    expect(CARVE.talkAction(withIt)).toEqual([]); // once an evening
    expect(withIt.s.dayFlags.used).toContain('talk');
  });
});
