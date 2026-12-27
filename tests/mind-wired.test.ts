import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

/** Deep winter, step 3: that the walls really come and go on the screen, that the sounds really play, and that neither follows you into someone else's camp. */
const knob = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
const node = () => ({ connect: (n: unknown) => n, disconnect() {}, start() {}, stop() {}, gain: knob(), frequency: knob(), Q: knob(), pan: knob(), delayTime: knob(), type: '', buffer: null, loop: false });
const noises: { loop: boolean; long: number }[] = [];
const ctx = {
  state: 'running', currentTime: 5, sampleRate: 100, destination: {}, createGain: node, createOscillator: node, createBiquadFilter: node, createStereoPanner: node, createDelay: node,
  createBufferSource: () => { const n = { ...node(), start: (_t: number, _o: number, long = 0) => { noises.push({ loop: n.loop, long }); } }; return n; },
  createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }), resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
};
vi.useFakeTimers();
vi.stubGlobal('window', { innerWidth: 800, innerHeight: 600, addEventListener() {}, AudioContext: class { constructor() { return ctx; } }, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (n: number) => clearTimeout(n) });
vi.stubGlobal('document', { addEventListener() {} });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { sound } = await import('../src/ui/sound');
const { CueOverlay } = await import('../src/ui/cues');
const { tourState } = await import('../src/ui/story');
const { shutIn } = await import('../src/sim/mind');
const { campOn } = await import('./winter-camp');

const shut = (n: number, hour = 12) => { const g = campOn(50, hour); g.s.mind!.shut = n; g.s.survivor.morale = 90; return g; };
let now = 1e6;
beforeEach(() => { vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { vi.restoreAllMocks(); });

describe('the walls on the screen', () => {
  const overlay = () => {
    const set = new Set<string>(), props: Record<string, string> = {};
    const walls = { style: { setProperty: (k: string, v: string) => { props[k] = v; } }, classList: { add: (c: string) => set.add(c), remove: (c: string) => set.delete(c), toggle: (c: string, on: boolean) => (on ? set.add(c) : set.delete(c)) } };
    const cv = { clientWidth: 390, clientHeight: 780, style: {}, getContext: () => null };
    return { o: new CueOverlay(cv as unknown as HTMLCanvasElement, { style: {} } as HTMLElement, walls as unknown as HTMLElement), set, props };
  };
  it('come in when you are shut in, let go when you get out, and are gone from the page only once they have', () => {
    const { o, set, props } = overlay(), g = shut(9);
    o.update(shut(0), false); expect(set.has('on')).toBe(false);
    o.update(g, false, true); expect([...set].sort()).toEqual(['in', 'on']); expect(Number(props['--walls'])).toBeCloseTo(0.75);
    g.s.mind!.shut = 0; o.update(g, false); expect(props['--walls']).toBe('0'); expect([...set]).toEqual(['on']);
    vi.advanceTimersByTime(4900); expect(set.has('on')).toBe(true); vi.advanceTimersByTime(1000); expect(set.has('on')).toBe(false);
  });
  it('and coming back while they go, they stay; at the end of a run they go', () => {
    const { o, set } = overlay(), g = shut(9); o.update(g, false); g.s.mind!.shut = 0; o.update(g, false); vi.advanceTimersByTime(3000); g.s.mind!.shut = 9; o.update(g, false); vi.advanceTimersByTime(9000); expect(set.has('on')).toBe(true);
    o.update(g, true); vi.advanceTimersByTime(6000); expect(set.has('on')).toBe(false);
  });
});

describe('the sounds', () => {
  const s = sound as unknown as { init(): void; mark(v: string): void; opening: { run: unknown }; enabled: boolean };
  const heard: string[] = [];
  beforeEach(() => { sound.silence(); heard.length = 0; const own = s.mark; vi.spyOn(s, 'mark').mockImplementation(function (this: unknown, v: string) { heard.push(v); own.call(sound, v); }); });
  s.enabled = true; s.init();
  const listen = (g: ReturnType<typeof shut>, inside: boolean, walls: number, seconds: number) => { for (let k = 0; k < seconds; k++) { now += 1000; sound.update(g, true, { inside, cues: { ...cues, walls } }); } };
  const cues = { frost: 0, pulse: 0, desat: 0, gloom: 0, sway: 0, thrum: 0, blink: 0, haze: 0, tunnel: 0, heartbeat: 0, ringing: 0, glare: 0, walls: 0 };
  it('of the walls play in your shelter, about once a minute or two, by day as well', () => {
    const odd = () => heard.filter((v) => v === 'walls' || v === 'call:murmur').length;
    listen(shut(11), true, 1, 900); expect(odd()).toBeGreaterThan(5); expect(odd()).toBeLessThan(16); expect(heard).toContain('walls');
    heard.length = 0; listen(shut(0), true, 0, 900); expect(odd()).toBe(0);
  });
  it('one long breath as you get out, whole, and only then', () => {
    const g = shut(9); listen(g, false, 1, 5); expect(heard).not.toContain('out');
    g.s.mind!.shut = 0; g.s.dayFlags.got = 'trip'; noises.length = 0; listen(g, false, 0, 30); expect(heard.filter((v) => v === 'out')).toHaveLength(1);
    expect(noises.filter((n) => n.long > 1.5 && n.loop).length).toBeGreaterThanOrEqual(2); // in and out, both longer than the noise they're made of may have left
  });
  it('not for what you did with the sound off', () => {
    const g = shut(9); listen(g, false, 1, 2); sound.toggle(); g.s.mind!.shut = 0; g.s.dayFlags.got = 'trip'; listen(g, false, 0, 20); sound.toggle(); listen(g, false, 0, 20); expect(heard).not.toContain('out');
  });
  it('and nothing of a run is kept when it is over', () => { const g = shut(9); listen(g, false, 1, 2); expect(s.opening.run).toBe(g); sound.silence(); expect(s.opening.run).toBeNull(); });
});

describe('a visitor on a camp tour', () => {
  it('has not been shut in there', () => { const g = shut(12); expect(shutIn(g)).toBe(1); const t = tourState(g.s); expect(t.mind!.shut).toBe(0); expect(g.s.mind!.shut).toBe(12); });
});
