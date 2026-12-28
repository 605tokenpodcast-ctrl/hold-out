/** Striking a light with a rod that wears and with a bow drill (#297), seeing to a chimney (#298), and what fire sounds like when it burns badly (#291, #298). Looks and sound only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Action, Structure } from '../../src/sim/state';
import { ROD_THIN } from '../../src/sim/balance';

/** A pretend audio clock: each source that was started, whether it goes round, and when it stops; and the last each gain was told to come to. */
interface Src { loop: boolean; at: number; stop: number; to: { level: number }[] }
let made: Src[] = [];
type N = Record<string, unknown> & { to: N[]; knob?: { level: number } };
const node = (src?: Src): N => {
  const set = { level: 1 }, tell = (v: number) => { set.level = v; }, knob = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const n = { to: [], knob: set, frequency: knob(), Q: knob(), pan: knob(), playbackRate: knob(), gain: { ...knob(), setTargetAtTime: tell, setValueAtTime: tell }, connect: (d: N) => { n.to.push(d); return d; }, disconnect() {} } as unknown as N;
  if (src) { Object.defineProperty(n, 'loop', { set: (v: boolean) => { src.loop = v; }, get: () => src.loop }); n.start = (t = 0) => { src.at = Math.max(t as number, ctx.currentTime); made.push(src); const walk = (m: N) => { for (const d of m.to ?? []) { if (d.knob) src.to.push(d.knob); walk(d); } }; walk(n); }; n.stop = (t = 0) => { src.stop = Math.max(t as number, ctx.currentTime); }; }
  return n;
};
const source = () => node({ loop: false, at: 0, stop: Infinity, to: [] });
const ctx = { state: 'running', currentTime: 5, sampleRate: 100, destination: node(), createGain: () => node(), createBufferSource: source, createOscillator: source, createBiquadFilter: () => node(), createStereoPanner: () => node(), createBuffer: (_c: number, n: number) => ({ duration: 2, getChannelData: () => new Float32Array(n), copyToChannel() {} }), resume: () => Promise.resolve(), suspend: () => Promise.resolve() };
const page = globalThis as unknown as Record<string, unknown>;
page.window = { innerWidth: 800, innerHeight: 600, addEventListener() {}, AudioContext: class { constructor() { return ctx; } }, setTimeout: () => 1, clearTimeout() {} };
page.document ??= { addEventListener() {} }; page.matchMedia ??= () => ({ matches: false });
const { sound } = await import('../../src/ui/sound');
const F = await import('../src/firenoise'), D = await import('../src/deeds');
const { rand } = await import('../src/kit'), { firePose, FireProps, fireTools } = await import('../src/firepose'), { Person } = await import('../src/people');
F.useFireNoises();
const s = sound as unknown as { init(): void; silence(): void; heard: { v: string }[]; fire: { roar: number; popGain: number; popEvery: number } };
sound.enabled = true; s.init();

const loops = () => made.filter((x) => x.loop && x.stop > ctx.currentTime + 2), heard = () => s.heard.map((h) => h.v);
beforeEach(() => { const r = rand(297); vi.spyOn(Math, 'random').mockImplementation(() => r()); vi.spyOn(performance, 'now').mockReturnValue(1e6); F.hushFires(); made = []; s.heard.length = 0; ctx.currentTime += 10; });
afterEach(() => { vi.restoreAllMocks(); });

const camped = (more: Partial<Structure> = {}, ...others: Partial<Structure>[]) => { const g = new Game(newGame('deed', 0, [])); g.s.inv = {}; g.s.structures = [more, ...others].map((o, i) => ({ id: 900 + i, type: 'campfire', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0, ...o }) as Structure); return g; };
const act = (id: string, st?: number) => ({ id, st }) as Action;

describe('striking a light (#297)', () => {
  it('knows which jobs are shown so, and with what: by what you have to strike with, and not when there are coals to blow on', () => {
    const g = camped(), G = g.s.gear; g.s.kit = ['ferro']; g.s.inv = {}; G.rod = 80; G.rod2 = 0; G.matches = 0;
    const by = D.deedOf(act('relight', 900), g); expect(by).toBe('ferro'); g.s.structures[0].coals = 30; expect(D.deedOf(act('relight', 900), g)).toBeNull(); expect(D.deedOf(act('build-campfire'), g)).toBe('ferro');
    g.s.structures[0] = { ...g.s.structures[0], built: false, progress: 0 }; expect(D.deedOf(act('work', 900), g), 'still building it').toBe(g.s.structures[0].progress + 5 >= 15 ? 'ferro' : null); g.s.structures[0].progress = 9998; expect(D.deedOf(act('work', 900), g)).toBe('ferro');
    for (const id of ['sweep', 'choke', 'damp'] as const) expect(D.deedOf(act(id, 900), g)).toBe(id); for (const id of ['fuel-log', 'cook', 'sleep', 'build-cabin']) expect(D.deedOf(act(id, 900), g), id).toBeNull();
    G.rod = 0; g.s.inv.bowdrill = 1; expect(D.deedOf(act('relight', 900), g) === 'drill' || D.deedOf(act('build-campfire'), g) === 'drill').toBe(true); g.s.inv = {}; expect(D.deedOf(act('build-campfire'), g)).toBeNull();
  });
  it('throws fewer, smaller, redder sparks as the rod wears, and poor ones once it is worn thin', () => {
    let was = D.shower(100); for (let left = 99; left >= 1; left--) { const q = D.shower(left); expect(q.n).toBeLessThanOrEqual(was.n); expect(q.reach).toBeLessThanOrEqual(was.reach); expect(q.white).toBeLessThanOrEqual(was.white); expect(D.rodThick(left)).toBeLessThan(D.rodThick(left + 1)); was = q; }
    expect(D.shower(100).n).toBeGreaterThan(35); expect(D.shower(ROD_THIN).n).toBeLessThan(D.shower(ROD_THIN + 1).n * 0.8); expect(D.shower(2).n).toBeGreaterThan(2); expect(D.rodThick(100)).toBe(1); expect(D.rodThick(3)).toBeGreaterThan(0.3); expect(D.shower(60, true).n).toBeGreaterThan(D.shower(60).n);
  });
  /** All of a job, from first to last: what it threw up, and how many strokes it took. */
  const through = (deed: 'ferro' | 'drill' | 'sweep' | 'choke' | 'damp' | 'match', left = 100) => {
    const g = camped(); g.s.gear.rod = left; g.s.gear.rod2 = 0; const it_ = new D.Doing(deed, g, D.LASTS[deed]), root = new THREE.Object3D(), smoke: number[] = [], sparks: number[] = []; let flashes = 0, doused = 0, t = 0;
    const at = { puffs: { add() { smoke.push(t); } }, sparks: { add() { sparks.push(t); } }, light: 1, flash() { flashes++; }, douse() { doused++; } } as unknown as Parameters<typeof it_.update>[2]; let last = 0;
    for (; t < D.LASTS[deed]; t += 20) { it_.update(20, root, at); expect(it_.strokes).toBeGreaterThan(last); last = it_.strokes; } return { it: it_, smoke, sparks, flashes, doused, strokes: last };
  };
  it('strikes a rod a few times over, thick with sparks from a new one and few from a worn one', () => {
    const fresh = through('ferro'), worn = through('ferro', 10); expect(fresh.flashes).toBeGreaterThanOrEqual(3); expect(fresh.flashes).toBeLessThanOrEqual(5); expect(worn.flashes).toBe(fresh.flashes); expect(worn.sparks.length).toBeLessThan(fresh.sparks.length / 4); expect(worn.it.thick).toBeLessThan(fresh.it.thick * 0.7); expect(heard()).toContain('strike:rod');
  });
  it('works a bow drill far longer, faster and faster, its smoke growing toward the end, panting', () => {
    expect(D.LASTS.drill).toBeGreaterThan(D.LASTS.ferro * 2); const q = through('drill'), half = D.LASTS.drill / 2; expect(q.sparks.length).toBe(0); expect(q.smoke.filter((t) => t < half).length).toBeLessThan(q.smoke.filter((t) => t >= half).length / 3); expect(q.smoke[0]).toBeGreaterThan(D.LASTS.drill * 0.2); expect(q.strokes).toBeGreaterThan(8);
    for (let p = 0; p < 1; p += 0.05) expect(D.drillSmoke(p + 0.05)).toBeGreaterThanOrEqual(D.drillSmoke(p));
  });
  it('flings snow on a hearth and hears it, and stops what it does to the hearth before it ends', () => { const q = through('choke'); expect(q.doused).toBeGreaterThanOrEqual(1); expect(q.doused).toBeLessThanOrEqual(3); expect(heard()).toContain('chimney:douse'); for (const d of ['sweep', 'damp'] as const) expect(through(d).it.mouth).toEqual({ sweep: 0, snow: 0, ash: 0 }); });
  it('holds each tool so that both arms reach, stroke after stroke, and shows only that one, its props with it', () => {
    const you = new Person('you'), shown = () => { const n: number[] = []; you.root.children.forEach((c, i) => { if (c.visible && i) n.push(i); }); return n; };
    for (const tool of ['match', 'ferro', 'bowdrill', 'broom', 'snow']) for (let i = 0; i < 80; i++) { const pose = firePose(tool, i / 20 % 1, () => 0)!; expect(Object.values(pose.pose).every(Number.isFinite), tool).toBe(true); you.update(0.05, i * 50, { stride: null, speed: 0, work: { strokes: i / 20, tool, thick: 0.5 } }); you.root.updateMatrixWorld(true); you.root.traverse((o) => { expect(Number.isFinite(o.position.x + o.quaternion.w), tool).toBe(true); }); }
    expect(firePose('axe', 0.5, () => 0)).toBeNull(); expect(firePose(undefined, 0.5, () => 0)).toBeNull(); you.update(0.05, 1, { stride: null, speed: 0, work: null }); const idle = shown().length; for (let i = 0; i < 8; i++) you.update(0.05, 1, { stride: null, speed: 0, work: { strokes: 0.9, tool: 'bowdrill' } }); // (brought out from behind your back) expect(shown().length, 'the bow, and the board it stands on').toBe(idle + 2); you.dispose();
    const m = new THREE.MeshBasicMaterial(), P = new FireProps(m), L = { lx: 0, ly: 0, lz: 0, lu: 0, lv: 0, lw: -1 }, on = () => P.group.children.filter((c) => c.visible).length; P.show(null, L, 0, 1); expect(on()).toBe(0); P.show('bowdrill', L, 1.2, 1); expect(on()).toBe(2); P.show('ferro', L, 1.2, 0.4); expect(on()).toBe(2); expect(Object.keys(fireTools(m)).length).toBe(5);
  });
});

describe('what a bad fire sounds like (#291, #298)', () => {
  it('goes round without a seam, as loud as any other, with enough in it for a phone to play', () => {
    for (const kind of ['hiss', 'roar', 'howl'] as const) { const d = F.bedRound(kind), rms = Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length), step = Math.sqrt(d.reduce((a, v, i) => a + (i ? (v - d[i - 1]) ** 2 : 0), 0) / d.length); expect(rms).toBeCloseTo(0.1, 2); expect(Math.max(...d.map(Math.abs))).toBeLessThan(0.75); expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThan(step * 6); let low = 0, body = 0; const k = 1 - Math.exp(-2 * Math.PI * 250 / F.RATE); for (const v of d) { low += k * (v - low); body += (v - low) ** 2; } expect(Math.sqrt(body / d.length), `${kind} above 250 Hz`).toBeGreaterThan(0.03); }
  });
  it('hisses under a green fire near you and thins its crackle, not under a dry one, one far off, or none', () => {
    const g = camped({ fuel: 200 }), f = g.s.structures[0], tick = () => { made = []; sound.update(g, true, {}); return { ...s.fire }; };
    const dry = tick(); expect(loops().length).toBe(0); f.wetSpruce = 200; const wet = tick(); expect(loops().length).toBe(1); expect(heard()).toContain('fire:hiss'); expect(wet.popGain).toBeLessThan(dry.popGain); expect(wet.popEvery).toBeGreaterThan(dry.popEvery); expect(wet.roar).toBeLessThan(dry.roar);
    const hiss = loops()[0]; tick(); expect(loops().length, 'one of it, not another each time').toBe(0); g.s.x += 9; tick(); expect(hiss.stop, 'out of hearing').toBeLessThan(ctx.currentTime + 2);
    g.s.x -= 9; tick(); const again = loops()[0]; expect(again).toBeTruthy(); s.silence(); expect(again.stop).toBeLessThan(ctx.currentTime + 2);
  });
  it('roars in the chimney over you, howls when it burns, is quieter outside and gone far off, and ends as it ends', () => {
    const g = camped({ type: 'cabin' }), c = g.s.structures[0]; expect(F.flueHeard(g, true).roar).toBe(0); c.rumble = g.s.minute + 20; const low = F.flueHeard(g, true); expect(low.roar).toBeGreaterThan(0.1); expect(low.howl).toBe(0); c.rumble = g.s.minute + 1; expect(F.flueHeard(g, true).roar).toBeGreaterThan(low.roar);
    delete c.rumble; c.flue = g.s.minute; const all = F.flueHeard(g, true); expect(all).toMatchObject({ roar: 1, howl: 1 }); g.s.x += 8; const out = F.flueHeard(g, false); expect(out.roar).toBeGreaterThan(0.1); expect(out.roar).toBeLessThan(0.6); g.s.x += 60; expect(F.flueHeard(g, false).roar).toBe(0); g.s.x -= 68;
    made = []; sound.update(g, true, { inside: true }); const both = loops(); expect(both.length).toBe(2); delete c.flue; sound.update(g, true, { inside: true }); expect(both.every((x) => x.stop < ctx.currentTime + 2)).toBe(true);
    c.flue = g.s.minute; made = []; sound.enabled = false; for (const f of [F.cough, F.match, F.rake, () => F.douse(1), () => F.pop(1, 1), () => F.scrape(1), () => F.brush(true), () => F.pant(1), () => F.drillStroke(true, 0.5, 1)]) f(); sound.update(g, true, { inside: true }); expect(made.length, 'muted').toBe(0); sound.enabled = true;
  });
});
