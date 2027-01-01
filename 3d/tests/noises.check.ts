/** The sounds made in code for this game alone: a pot or pan on the fire (#279), the cabin's door and chimney (#280), and ice being chopped (#281). */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Action, Structure } from '../../src/sim/state';
import type { Weather } from '../../src/sim/climate';
import { Coast } from '../src/coast';

/** What was started on a pretend audio clock: each source, when it stops, and how loud its last gain was ever asked to be. */
interface Src { kind: 'noise' | 'tone'; at: number; stop: number; loop: boolean; gains: Knob[] }
interface Knob { value: number; peak: number; first: number | null; targets: [number, number][]; cancelled: number }
let made: Src[] = [];
const knob = (): Knob & Record<string, unknown> => {
  const k = { value: 0, peak: 0, first: null as number | null, targets: [] as [number, number][], cancelled: 0 };
  const to = (v: number) => { if (k.first === null) k.first = v; k.peak = Math.max(k.peak, v); };
  return Object.assign(k, { setValueAtTime: to, linearRampToValueAtTime: to, exponentialRampToValueAtTime: to, setTargetAtTime: (v: number, t: number) => { to(v); k.targets.push([v, t]); }, cancelScheduledValues: () => { k.cancelled++; k.targets = k.targets.filter(([, t]) => t <= ctx.currentTime); } });
};
interface Node { to: Node[]; gain: Knob; src?: Src; off: boolean }
const node = (src?: Src) => {
  const n: Node & Record<string, unknown> = { to: [], gain: knob(), src, off: false, frequency: knob(), Q: knob(), pan: knob(), playbackRate: knob(), type: '', buffer: null, connect: (d: Node) => { n.to.push(d); return d; }, disconnect: () => { n.off = true; } };
  if (src) {
    Object.defineProperty(n, 'loop', { set: (v: boolean) => { src.loop = v; }, get: () => src.loop });
    n.start = (t = 0, _from = 0, secs = Infinity) => { src.at = Math.max(t, ctx.currentTime); src.stop = src.at + secs; made.push(src); const walk = (m: Node) => { for (const d of m.to) if (d.gain) { src.gains.push(d.gain); walk(d); } }; walk(n); };
    n.stop = (t = 0) => { src.stop = Math.max(t, ctx.currentTime); };
  }
  return n;
};
const source = (kind: Src['kind']) => () => node({ kind, at: 0, stop: Infinity, loop: false, gains: [] });
const ctx = {
  state: 'running', currentTime: 5, sampleRate: 100, destination: node(),
  createGain: () => node(), createBufferSource: source('noise'), createOscillator: source('tone'), createBiquadFilter: () => node(), createStereoPanner: () => node(),
  createBuffer: (_c: number, n: number) => ({ duration: 2, getChannelData: () => new Float32Array(n), copyToChannel() {} }), resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
};
const page = globalThis as unknown as Record<string, unknown>;
page.window = { innerWidth: 800, innerHeight: 600, addEventListener() {}, AudioContext: class { constructor() { return ctx; } }, setTimeout: () => 1, clearTimeout() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { sound } = await import('../../src/ui/sound');
const plainWork = sound.work, plainKnock = sound.doorKnock;
const N = await import('../src/noises');
const { workFor } = await import('../../src/game/work-look');
const { WorldScene } = await import('../src/World3D');
N.useNoises();
const s = sound as unknown as { init(): void; nextGust: number; nextAmb: number; nextGroan: number; live: number; heard: { v: string }[]; fireOut: Node; amb: Node; fx: Node };
sound.enabled = true; s.init();

const kit = (...k: string[]) => (item: string) => k.includes(item);
/** How loud a source was asked to be, by all the knobs it goes through that were ever set. */
const loud = (x: Src) => x.gains.reduce((a, k) => a * (k.peak || k.value || 1), 1);
const heard = () => s.heard.map((h) => h.v);
/** Still sounding `secs` from now. */
const going = (secs: number) => made.filter((x) => x.stop > ctx.currentTime + secs);
beforeEach(() => { made = []; s.heard.length = 0; ctx.state = 'running'; ctx.currentTime = 5; sound.enabled = true; N.hushChimney(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('#279: a pot or pan on the fire', () => {
  it('boils for water, tea and a stew, sizzles for a pan, only spits now and then for meat on a stick, and is silent for the rest', () => {
    for (const has of [kit('pot'), kit('pot', 'pan')]) for (const id of ['boil', 'tea', 'tea-c']) expect(N.onTheFire(id, has), id).toBe('boil');
    expect(N.onTheFire('boil', kit('pan'))).toBe('boil'); // a litre at a time
    expect(N.onTheFire('cook', kit('pot'))).toBe('boil');
    expect(N.onTheFire('cook', kit('pan'))).toBe('sizzle'); expect(N.onTheFire('cook', kit('pan', 'pot'))).toBe('sizzle'); expect(N.onTheFire('render', kit('pan'))).toBe('sizzle');
    expect(N.onTheFire('cook', kit('knife'))).toBe('spit');
    for (const id of ['smoke', 'salt', 'salt-fish', 'bannock', 'drink-raw', 'fill', 'fuel-log', 'bank', 'relight', 'pound', 'sleep', 'icehole', 'harmonica']) expect(N.onTheFire(id, kit('pot', 'pan')), id).toBeNull();
  });
  it('is one round of sound that swells in from nothing, at the fire, and ends with the job by itself', () => {
    for (const kind of ['boil', 'sizzle'] as const) {
      made = []; N.simmer(kind, 1, 0.8);
      expect(made, kind).toHaveLength(1); const [bed] = made;
      expect(bed.loop).toBe(true); expect(bed.gains[0].first, 'no click as it starts').toBe(0); expect(bed.gains).toContain(s.fireOut.gain);
      const [up, down] = bed.gains[0].targets; expect(up[0]).toBeGreaterThan(0); expect(down[0]).toBe(0); expect(down[1]).toBeCloseTo(5.8);
      expect(bed.stop, 'time to fade').toBeGreaterThan(6.1); expect(bed.stop, 'and no longer').toBeLessThan(6.8);
      expect(heard()).toEqual([`pot:${kind}`]); s.heard.length = 0;
    }
  });
  it('is quieter from further off and over a dying fire or coals, and further off than you hear a fire, silent', () => {
    const at = (near: number) => { made = []; N.simmer('boil', near, 1); return made.length ? loud(made[0]) : 0; };
    expect(at(0.5)).toBeCloseTo(at(1) / 2); expect(at(0)).toBe(0);
    expect(N.underFire(200, 0, 1)).toBe(1); expect(N.underFire(20, 0, 1)).toBeLessThan(0.7); expect(N.underFire(0, 80, 1)).toBeLessThan(0.4); expect(N.underFire(0, 20, 1)).toBeLessThan(0.1); expect(N.underFire(200, 0, 3)).toBeLessThan(0.7); expect(N.underFire(200, 0, 8)).toBe(0);
  });
  it('stops short when the job is broken off, fading from wherever it had got to', () => {
    const stop = N.simmer('boil', 1, 3)!; ctx.currentTime = 5.4; stop();
    const [bed] = made, g = bed.gains[0]; expect(g.cancelled).toBe(1); expect(g.targets.at(-1)).toEqual([0, 5.4]); expect(bed.stop).toBeLessThan(6.2); expect(bed.stop).toBeGreaterThan(5.6);
    stop(); expect(g.cancelled, 'once').toBe(1);
  });
  it('still fits the shared sound code it reaches into', () => { const x = sound as unknown as Record<string, unknown>; expect(x.white).toBeTruthy(); expect(x.noise).toBeTruthy(); expect(typeof x.nextGust).toBe('number'); });
  it('starts nothing muted or asleep, and one cut short while the clock stands still is not there when it goes on', () => {
    sound.enabled = false; expect(N.simmer('boil', 1, 1)).toBeNull(); sound.enabled = true;
    ctx.state = 'suspended'; for (const k of ['boil', 'sizzle', 'spit'] as const) expect(N.simmer(k, 1, 1)).toBeNull(); expect(made).toEqual([]);
    ctx.state = 'running'; const stop = N.simmer('boil', 1, 2)!; ctx.state = 'suspended'; stop(); expect(made[0].stop).toBe(ctx.currentTime);
  });
  it('spits at most once in a job, and in many not at all', () => {
    let n = 0; for (let i = 0; i < 200; i++) { made = []; s.live = 0; N.simmer('spit', 1, 0.8); if (made.length) n++; expect(made.every((x) => !x.loop && x.stop < 6.2)).toBe(true); }
    expect(n).toBeGreaterThan(40); expect(n).toBeLessThan(140);
  });
  it('the rounds themselves: as loud as each other, no lone peaks, no seam where they come round, and the pan far brighter than the pot', () => {
    const cross = (d: Float32Array) => { let n = 0; for (let i = 1; i < d.length; i++) if (d[i] * d[i - 1] < 0) n++; return n / (d.length / N.POT_RATE); };
    const [pot, pan] = [N.potRound('boil'), N.potRound('sizzle')];
    for (const d of [pot, pan]) {
      let sum = 0, peak = 0, step = 0; for (let i = 0; i < d.length; i++) { sum += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); if (i) step = Math.max(step, Math.abs(d[i] - d[i - 1])); }
      expect(Math.sqrt(sum / d.length)).toBeCloseTo(0.1, 3); expect(peak).toBeLessThan(0.9); expect(peak).toBeGreaterThan(0.25); expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThanOrEqual(step); expect(d.length / N.POT_RATE).toBeGreaterThanOrEqual(3.5); // no job is shown for longer than 3.2 s
    }
    expect(cross(pan)).toBeGreaterThan(cross(pot) * 3);
  });
});

/** The world, with only what a job needs of it, and its timers run by hand. */
const world = (over: Partial<Record<string, unknown>> = {}) => {
  const g = new Game(newGame('noises', 0, ['axe', 'pot', 'knife'], 'Robin')), due: [number, () => void][] = [], no = () => {};
  const w = Object.assign(Object.create(WorldScene.prototype) as Record<string, unknown>, {
    g, busy: false, room: null, inside: null, yaw: 0, cam: { fadeTo: 1 }, work: null, timers: new Set(), unbind: null,
    ui: { showProgress: no, hideProgress: no, save: no, refresh: no }, later: (ms: number, fn: () => void) => due.push([ms, fn]),
    camp: { fireAt: () => null, layFire: () => null, refresh: no, hulls: [], targets: [], dirOf: () => [0, -1], turnOf: () => 0, doorAt: () => null, lashAt: () => null, rackAt: () => null, hungAt: () => null, potAt: () => null, strung: no, swing: no }, far: {}, land: { relief: { at: () => 0, creekAt: () => 0 } }, own: new THREE.Vector3(g.s.x * 2, 0, g.s.y * 2), me: new THREE.Vector3(g.s.x * 2, 0, g.s.y * 2), gave: { x: 0, z: 0 }, coast: new Coast(), now: 0, floor: () => 0, solidsNear: no, you: { root: new THREE.Object3D(), tidy: no }, contactAt: new THREE.Vector3(), tracks: { drag: { before: no, after: no } }, plants: { clearFelled: no, touch: no, spots: new Map() },
  }, over);
  const job = (id: string, run: () => void = no, more: Partial<Action> = {}) => (WorldScene.prototype as unknown as { runAction(a: Action): void }).runAction.call(w, { id, label: id, minutes: 40, activity: 1, run, ...more });
  return { g, w, job, done: () => { ctx.currentTime += 0.88; for (const [, fn] of due.splice(0)) fn(); } };
};
const fire = (g: Game, fuel = 200, coals = 0): Structure => { const st = { id: 77, type: 'campfire', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9, built: true, fuel, coals, lastCheck: 0 } as Structure; g.s.structures.push(st); return st; };

describe('#279: the job and its sound', () => {
  it('boiling starts with the job and is over with it; smoking makes none', () => {
    const { g, job, done } = world(), st = fire(g);
    job('boil', undefined, { st: st.id }); expect(heard()).toEqual(['pot:boil']); expect(going(0.5)).toHaveLength(1);
    done(); expect(going(0.75)).toHaveLength(0);
    s.heard.length = 0; made = []; job('salt'); job('fill'); done(); expect(heard()).toEqual([]);
  });
  it('is quieter over coals than over flames', () => {
    const over = (fuel: number, coals: number) => { const { g, job, done } = world(), st = fire(g, fuel, coals); made = []; job('boil', undefined, { st: st.id }); const l = loud(made[0]); done(); return l; };
    expect(over(0, 80)).toBeLessThan(over(200, 0) * 0.7);
  });
  it('leaving the run in the middle of it stops it', () => {
    const src = readFileSync(new URL('../src/World3D.ts', import.meta.url), 'utf8'), end = src.slice(src.indexOf('  destroy() {'), src.indexOf('// ---------- The map underfoot'));
    expect(end).toMatch(/this\.simmering\?\.\(\)/); expect(end).toMatch(/hushChimney\(\)/);
    const { g, w, job } = world(), st = fire(g); job('boil', undefined, { st: st.id, minutes: 140 }); expect(going(2)).toHaveLength(1);
    (w.simmering as () => void)(); expect(going(0.75)).toHaveLength(0);
  });
});

describe('#280: the cabin\'s door', () => {
  const peak = (shut: boolean) => { made = []; N.door(shut); return Math.max(...made.filter((x) => x.kind === 'tone').map(loud)); };
  it('shuts with a deep thud and a rattle after it, and opens with a much lighter one', () => {
    made = []; N.door(true); const low = made.filter((x) => x.kind === 'tone'), first = Math.min(...made.map((x) => x.at));
    expect(low.length).toBeGreaterThan(1); expect(made.filter((x) => x.kind === 'noise' && x.at > first + 0.04).length, 'the latch').toBeGreaterThanOrEqual(2);
    expect(made.every((x) => x.stop < 5.9)).toBe(true); expect(peak(false)).toBeLessThan(peak(true) * 0.5); expect(heard()).toEqual(['door:shut', 'door:open', 'door:shut']);
  });
  it('is the door you shut or open from outside, or that falls to behind you; the medic\'s knock and a builder\'s are what they were', () => {
    const { g, w, job, done } = world(), st = { id: 5, type: 'cabin', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure; g.s.structures.push(st);
    job('door', () => { st.doorShut = true; }, { st: 5 }); expect(heard()).toEqual([]); done(); expect(heard()).toEqual(['door:shut']);
    job('door', () => { st.doorShut = false; }, { st: 5 }); done(); expect(heard()).toEqual(['door:shut', 'door:open']);
    const src = readFileSync(new URL('../src/World3D.ts', import.meta.url), 'utf8'); expect(src).not.toMatch(/sound\.work\('knock'/); expect(src).toMatch(/if \(st\.doorShut\) door\(true/); expect(src).toMatch(/sound\.doorKnock\(\)/); void w;
    expect(sound.doorKnock).toBe(plainKnock); expect(workFor('build-cabin')!.sound).toBe('knock'); s.heard.length = 0; made = []; sound.work('knock', 100); expect(heard()).toEqual([]); expect(made.length).toBeGreaterThan(0);
  });
  it('makes none muted or asleep', () => { ctx.state = 'suspended'; N.door(true); N.door(false); ctx.state = 'running'; sound.enabled = false; N.door(true); expect(made).toEqual([]); });
});

describe('#280: the chimney in a storm', () => {
  it('howls only where there is a hearth and only in wind: seldom and faintly in a windy day, more in a blizzard', () => {
    for (const w of ['clear', 'overcast', 'rain', 'snow'] as Weather[]) expect(N.chimneyHowl(w, 1, true), w).toBeNull();
    for (const w of ['wind', 'blizzard'] as Weather[]) expect(N.chimneyHowl(w, 1, false), w).toBeNull();
    const [wind, storm] = [N.chimneyHowl('wind', 0.5, true)!, N.chimneyHowl('blizzard', 0.5, true)!];
    expect(storm.odds).toBeGreaterThan(wind.odds * 2); expect(storm.level).toBeGreaterThan(wind.level * 1.5); expect(N.chimneyHowl('blizzard', 1, true)!.level).toBeGreaterThan(storm.level);
  });
  /** The HUD's own pace, every two seconds for `secs`: how many times it howled. */
  const listen = (type: string, weather: Weather, inside: boolean, secs = 600) => {
    const g = new Game(newGame('noises', 0, [], 'Robin')); Object.defineProperty(g.climate, 'weather', { get: () => weather });
    g.s.structures.push({ id: 5, type, x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure);
    let now = 1e6; vi.spyOn(performance, 'now').mockImplementation(() => now); s.heard.length = 0; s.nextGust = 0; let n = 0, most = 0;
    for (let t = 0; t < secs; t += 2) { now += 2000; ctx.currentTime += 2; s.nextAmb = s.nextGroan = 1e12; made = made.filter((x) => x.stop > ctx.currentTime); s.live = 0; s.heard.length = 0; sound.update(g, true, { inside, open: 0.5 }); n += heard().filter((v) => v === 'chimney').length; most = Math.max(most, made.filter((x) => x.loop && x.gains.includes(s.amb.gain)).length); }
    return { n, most, g };
  };
  it('rides on the gusts, one at a time, and only in a cabin with you in it', () => {
    const storm = listen('cabin', 'blizzard', true), wind = listen('cabin', 'wind', true);
    expect(storm.n).toBeGreaterThan(25); expect(wind.n).toBeLessThan(storm.n / 2); expect(storm.most).toBe(1);
    for (const [type, w, inside] of [['aframe', 'blizzard', true], ['debris', 'wind', true], ['cabin', 'blizzard', false], ['cabin', 'snow', true], ['cabin', 'clear', true]] as const) expect(listen(type, w, inside).n, `${type} ${w} ${inside}`).toBe(0);
  });
  it('dies away when you go out, when the run ends and when the game goes quiet', () => {
    const g = listen('cabin', 'blizzard', true, 2).g;
    for (const end of [() => sound.update(g, true, { inside: false, open: 0.5 }), () => sound.update(g, false), () => sound.silence()]) {
      made = []; N.hushChimney(); N.moan(1); expect(going(2)).toHaveLength(1); expect(made[0].gains[0].first).toBe(0); end(); expect(going(1)).toHaveLength(0);
    }
  });
  it('is not the wolves, and turns nothing else up', () => {
    made = []; N.hushChimney(); N.moan(1); expect(made.every((x) => x.kind === 'noise'), 'breath, not a voice').toBe(true); expect(heard()).toEqual(['chimney']);
    const src = readFileSync(new URL('../src/noises.ts', import.meta.url), 'utf8'); expect(src).not.toMatch(/windGain|rainGain|hushGain|gust\./);
  });
});

describe('#281: chopping ice', () => {
  it('has a chip of its own in this game for every ice job, and leaves every other job\'s sound be', () => {
    for (const id of ['icehole', 'shorehole', 'rechip', 'icetest']) expect(workFor(id)!.sound, id).toBe('ice');
    const by = (work: typeof sound.work) => { made = []; work.call(sound, 'ice', 90); return made; };
    const old = by(plainWork), now = by(sound.work), first = Math.min(...now.map((x) => x.at));
    expect(old.filter((x) => x.at > first + 0.05)).toHaveLength(0); expect(now.filter((x) => x.at > first + 0.05).length, 'splinters skittering off').toBeGreaterThanOrEqual(4); expect(now.every((x) => x.stop < 5.8)).toBe(true);
    ctx.state = 'suspended'; made = []; sound.work('ice', 90); expect(made).toEqual([]);
  });
  /** On the ice, by what the job does to the holes. */
  const chop = (id: string, run: (g: Game) => void, holes: number[] = [], used: Record<number, number> = {}) => {
    const w = world(); w.g.s.minute = 40 * 1440; w.g.s.iceHoles = [...holes]; w.g.s.iceUsed = { ...used };
    w.job(id, () => run(w.g)); const before = heard().includes('ice:slosh'); w.done(); return { before, after: heard().includes('ice:slosh') };
  };
  const open = (h: number) => (g: Game) => { g.s.minute += 60; if (!g.s.iceHoles.includes(h)) g.s.iceHoles.push(h); g.s.iceUsed![h] = g.s.minute; };
  it('sloshes once as the hole breaks through, when the job is done and not before', () => {
    for (const id of ['icehole', 'shorehole']) { s.heard.length = 0; expect(chop(id, open(50)), id).toEqual({ before: false, after: true }); expect(heard().filter((v) => v === 'ice:slosh')).toHaveLength(1); }
    s.heard.length = 0; expect(chop('rechip', open(50), [50], { 50: 0 }), 'the skin off an old hole').toEqual({ before: false, after: true });
  });
  it('makes no slosh for a test of the ice, or for a job that never got through', () => {
    expect(chop('icetest', () => {}, [50], { 50: 40 * 1440 }).after).toBe(false);
    expect(chop('icehole', (g) => { g.s.minute += 20; }).after, 'broken off').toBe(false); expect(chop('shorehole', (g) => { g.s.survivor.wetness = 70; }).after, 'the shelf gave way').toBe(false); expect(chop('rechip', () => {}, [50], { 50: 0 }).after).toBe(false);
    ctx.state = 'suspended'; made = []; N.slosh(); expect(made).toEqual([]);
  });
});

describe('#290, #295, #296: the hunt and its hides', async () => {
  const H = await import('../src/huntnoises');
  it('snaps a shaft, and works a knife a stroke at a time: short, let to end by themselves, and none with the sound off or the page away', () => {
    for (const [name, play] of [['snap:rock', () => H.snap('rock')], ['snap:wood', () => H.snap('wood')], ...(['slice', 'flay', 'scrape', 'rub'] as const).map((k) => [`knife:${k}`, () => H.stroke(k)])] as [string, () => void][]) {
      made = []; s.heard.length = 0; play(); expect(heard(), name).toEqual([name]); expect(made.length, name).toBeGreaterThan(1); expect(made.some((x) => x.loop), name).toBe(false); expect(going(1), name).toEqual([]);
      for (const x of made) { expect(loud(x), name).toBeGreaterThan(0); expect(loud(x), name).toBeLessThan(0.3); }
      made = []; sound.enabled = false; play(); sound.enabled = true; ctx.state = 'suspended'; play(); ctx.state = 'running'; expect(made, name).toEqual([]);
    }
  });
  it('has the wolves howl by a kill at night, not over and over, and by none in the day or once it is gone', () => {
    const { g } = world(), wolves = vi.fn(), was = (s as unknown as { wolves: unknown }).wolves; Object.assign(s, { wolves, claim: () => true }); g.s.minute = 40 * 1440; g.s.carcass = { x: g.tx + 9, y: g.ty, kcal: 9000, kind: 'deer', at: 1 } as never;
    H.hushHowls(); H.nightHowls(g, 0.1, 100); expect(wolves, 'by day').not.toHaveBeenCalled(); H.nightHowls(g, 1, 105); expect(wolves, 'not as it gets dark').not.toHaveBeenCalled(); H.nightHowls(g, 1, 120); expect(wolves).toHaveBeenCalledTimes(1);
    const [level, at] = wolves.mock.calls[0]; expect(level).toBeGreaterThan(0.6); expect(Math.hypot(at.x - g.s.x, at.y - g.s.y), 'beyond it').toBeGreaterThan(9); for (let t = 121; t < 170; t++) H.nightHowls(g, 1, t); expect(wolves).toHaveBeenCalledTimes(1);
    g.s.carcass = null; g.s.guts = null; for (let t = 170; t < 900; t++) H.nightHowls(g, 1, t); expect(wolves).toHaveBeenCalledTimes(1); Object.assign(s, { wolves: was }); delete (s as unknown as { claim?: unknown }).claim;
  });
});
