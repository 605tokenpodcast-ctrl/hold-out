import { describe, it, expect, vi } from 'vitest';

/**
 * A hidden tab holds the audio clock still while the HUD's timer goes on calling sound.update(). Rain and
 * fire went on starting grains at that frozen moment, hundreds of them, and all sounded at once on return.
 */
const started: string[] = [];
const knob = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
const node = (kind: string) => ({
  connect: (n: unknown) => n, disconnect() {}, start: () => started.push(kind), stop() {},
  gain: knob(), frequency: knob(), Q: knob(), pan: knob(), delayTime: knob(), type: '', buffer: null, loop: false,
});
const ctx = {
  state: 'running', currentTime: 5, sampleRate: 100, destination: {},
  createGain: () => node('gain'), createBufferSource: () => node('noise'), createOscillator: () => node('tone'),
  createBiquadFilter: () => node('filter'), createStereoPanner: () => node('pan'), createDelay: () => node('delay'),
  createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
};
vi.stubGlobal('window', { innerWidth: 800, innerHeight: 600, addEventListener() {}, AudioContext: class { constructor() { return ctx; } }, setTimeout: () => 1, clearTimeout() {} });
vi.stubGlobal('document', { addEventListener() {} });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { sound } = await import('../src/ui/sound');
const { Game } = await import('../src/sim/game');
const { newGame } = await import('../src/sim/state');

type Inside = Record<'init' | 'drops' | 'crackle' | 'creak' | 'whoosh' | 'loon' | 'wolves' | 'splash' | 'dripIn', (...a: unknown[]) => void> & { rainLevel: number; fireLevel: number; dropTimer: number; crackleTimer: number; live: number };
const s = sound as unknown as Inside;
sound.enabled = true;
s.init();

describe('sound in a hidden tab', () => {
  it('rain and a fire start nothing while the clock stands still, and go on when you come back', () => {
    const g = new Game(newGame('rain-1', 0, ['tarp'], 'Robin'));
    Object.defineProperty(g.climate, 'weather', { get: () => 'rain' });
    g.s.structures.push({ id: 1, type: 'campfire', x: Math.floor(g.s.x) + 1, y: Math.floor(g.s.y), progress: 9, built: true, fuel: 300, coals: 0, lastCheck: 0 });
    ctx.state = 'suspended';
    s.dropTimer = s.crackleTimer = 0; // as the tab's own handler leaves them
    started.length = 0;
    for (let i = 0; i < 30; i++) sound.update(g, true, {});
    expect(s.fireLevel).toBe(1);
    expect(started).toEqual([]);
    expect([s.dropTimer, s.crackleTimer]).toEqual([0, 0]);
    ctx.state = 'running';
    sound.update(g, true, {});
    expect(started.length).toBeGreaterThan(0);
    expect(s.dropTimer && s.crackleTimer).toBeTruthy();
  });

  it('no other voice waits for the clock either', () => {
    s.rainLevel = 0.1; s.fireLevel = 1;
    const voices: [string, () => void][] = [
      ['drops', () => s.drops()], ['crackle', () => s.crackle()], ['creak', () => s.creak(1)], ['whoosh', () => s.whoosh(1)],
      ['loon', () => s.loon()], ['wolves', () => s.wolves(1)], ['splash', () => s.splash(false)], ['dripIn', () => s.dripIn()],
    ];
    for (const [name, play] of voices) {
      s.live = 0;
      ctx.state = 'suspended'; started.length = 0;
      play();
      expect(started, `${name}, hidden`).toEqual([]);
      ctx.state = 'running';
      play();
      expect(started.length, `${name}, back`).toBeGreaterThan(0);
    }
  });
});
