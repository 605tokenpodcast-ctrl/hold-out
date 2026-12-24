// #53 the survivor's figure carries their condition, and #74 their body sounds like it.
// Looks and sound only: nothing here changes the sim.
import { describe, it, expect } from 'vitest';
import { newGame } from '../src/sim/state';
import type { Survivor } from '../src/sim/state';
import { WEIGHT_WARN, WEIGHT_PULL } from '../src/sim/balance';
import { bodyLook, bodyKey, parseBodyKey, survKey, bodyMotion, limpRate, PLAIN } from '../src/game/body';
import { bodyMix, LIMP_SOFT } from '../src/ui/sound-mix';

const fresh = (): Survivor => ({ core: 98.6, stomach: 800, weight: 180, startWeight: 180, hydration: 90, morale: 70, fatigue: 20, wetness: 0, cut: -1, sprainMin: 0, illnessMin: 0, hypoMin: 0, dehydMin: 0, warned: {} });
const at = (x: Partial<Survivor>) => ({ ...fresh(), ...x });

const world = Object.values(import.meta.glob('../src/game/WorldScene.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;

describe('#53 a body you can read', () => {
  it('a drop off a soaked parka falls every frame: at work, in a menu and once you are dry, none hangs in the air', () => {
    const falls = world.indexOf('this.dripsFall(this.time.now)'), stops = world.indexOf('if (g.s.exit || this.busy || this.ui.paused()) {');
    expect(falls).toBeGreaterThan(0);
    expect(falls).toBeLessThan(stops);
    expect(world).toMatch(/if \(v\.wetness > 40\) this\.drip\(now\)/); // only new drops need a soaked parka
  });

  it('a fresh survivor is the plain figure (same textures as before)', () => {
    expect(bodyKey(bodyLook(fresh(), 0))).toBe(PLAIN);
    expect(survKey('down', 2, PLAIN)).toBe('surv_down2');
    expect(survKey('down', 2, '21000')).toBe('surv_down2_21000');
  });

  it('thinner in 3 stages as the weight goes, the last before the medics pull you', () => {
    const thin = (lostPct: number) => bodyLook(at({ weight: 180 * (1 - lostPct) }), 0).thin;
    expect([0, 0.05, 0.1, 0.15, WEIGHT_WARN - 0.05, WEIGHT_WARN].map(thin)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(WEIGHT_WARN - 0.05).toBeLessThan(WEIGHT_PULL);
  });

  it('hunched in the cold, more so below 95 °F; shivering only while standing', () => {
    expect([97, 95.9, 94.8].map((core) => bodyLook(at({ core }), 0).hunch)).toEqual([0, 1, 2]);
    expect([97, 95.9, 94.8].map((core) => bodyMotion(at({ core }), 0).shiver)).toEqual([0, expect.any(Number), expect.any(Number)]);
    expect(bodyMotion(at({ core: 94.8 }), 0).shiver).toBeGreaterThan(bodyMotion(at({ core: 95.9 }), 0).shiver);
  });

  it('soaked, spent, frostbitten and sprained each show', () => {
    expect(bodyLook(at({ wetness: 41 }), 0).wet).toBe(true);
    expect(bodyLook(at({ wetness: 40 }), 0).wet).toBe(false);
    expect(bodyLook(at({ fatigue: 85 }), 0).headDown).toBe(true);
    expect(bodyMotion(at({ fatigue: 85 }), 0)).toMatchObject({ sway: expect.any(Number), cadence: 0.75 });
    expect(bodyMotion(at({ fatigue: 85 }), 0).sway).toBeGreaterThan(0);
    expect(bodyLook(at({ morale: 10 }), 0).headDown).toBe(true);
    expect(bodyLook(fresh(), 2000).frost).toBe(true);
    expect(bodyMotion(fresh(), 2000).cadence).toBeLessThan(1);
    expect(bodyMotion(at({ sprainMin: 300 }), 0).limp).toBe(true);
    // A limp: one step hurried, the other dragged, and over a full cycle the stride count is about the same.
    expect(limpRate(1)).toBeGreaterThan(1);
    expect(limpRate(3)).toBeLessThan(1);
    expect(limpRate(0)).toBe(1);
  });

  it('the playtest wreck (−40 lb, 94 °F, soaked, exhausted, beaten down) no longer looks like day 1', () => {
    const wreck = bodyLook(at({ weight: 140, core: 94, wetness: 90, fatigue: 95, morale: 5 }), 0);
    expect(wreck).toEqual({ thin: 2, hunch: 2, wet: true, headDown: true, frost: false });
    expect(bodyKey(wreck)).not.toBe(PLAIN);
    expect(parseBodyKey(bodyKey(wreck))).toEqual(wreck);
  });

  it('keys stay bounded (at most 72 looks) and the look is read from a real new game', () => {
    const keys = new Set<string>();
    for (const weight of [180, 160, 140]) for (const core of [98, 95.5, 94]) for (const wetness of [0, 90]) for (const fatigue of [0, 95]) for (const fb of [0, 10]) {
      keys.add(bodyKey(bodyLook(at({ weight, core, wetness, fatigue }), fb)));
    }
    expect(keys.size).toBeLessThanOrEqual(72);
    const g = newGame('test', 0, ['axe']);
    expect(bodyKey(bodyLook(g.survivor, g.frostbite))).toBe(PLAIN);
  });
});

describe('#74 your body, out loud', () => {
  const v = (x: Partial<Survivor>) => ({ ...at(x) });
  it('silent at good condition', () => {
    expect(bodyMix(v({}), true, true)).toEqual({ breath: 0, breathEvery: 1.7, chatter: null, growl: null, cough: null, limp: false, wince: null });
  });
  it('breathing when spent, louder walking or working', () => {
    const still = bodyMix(v({ fatigue: 85 }), false, false), walking = bodyMix(v({ fatigue: 85 }), true, false);
    expect(still.breath).toBeGreaterThan(0);
    expect(walking.breath).toBeGreaterThan(still.breath);
    expect(walking.breathEvery).toBeLessThan(still.breathEvery);
    expect(bodyMix(v({ fatigue: 60 }), false, true).breath).toBeGreaterThan(0); // hard work
  });
  it('teeth chatter in the cold, more often below 95 °F', () => {
    const mild = bodyMix(v({ core: 95.8 }), false, false).chatter!, deep = bodyMix(v({ core: 94.5 }), false, false).chatter!;
    expect(mild[0]).toBeGreaterThanOrEqual(10); expect(mild[1]).toBeLessThanOrEqual(30);
    expect(deep[1]).toBeLessThan(mild[1]);
  });
  it('a growl on an empty stomach (rarely), a cough when ill, a soft foot with a sprain', () => {
    expect(bodyMix(v({ stomach: 0 }), false, false).growl![0]).toBeGreaterThanOrEqual(120); // a few game hours apart
    expect(bodyMix(v({ illnessMin: 600 }), false, false).cough).not.toBeNull();
    expect(bodyMix(v({ sprainMin: 600 }), true, false).limp).toBe(true);
    expect(LIMP_SOFT).toBeLessThan(1);
  });
});
