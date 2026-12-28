import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * The whole of the sound, put together as main.ts does it, and a run of the game played to it through speakers that only take notes: every
 * recording that starts or stops is written down by its name.
 */
const file = (k: string) => { const b = readFileSync(new URL(`../src/art/${k}.bin`, import.meta.url)); return new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
const names = new Map<string, string>(), key = (mp3: ArrayBuffer) => `${mp3.byteLength}:${new Uint8Array(mp3, Math.floor(mp3.byteLength / 2), 12)}`;
let letMore = () => {}; const more = new Promise<void>((r) => { letMore = r; });
vi.mock('../src/packed', () => ({ packed: async (url: string) => { const k = url.includes('foley') ? 'foley' : 'sounds'; if (k === 'foley') await more; return file(k); } }));

let made = 0; // sounds worked out in code, which have no name
const played: { name: string; end: number; loop: boolean; from: Node }[] = [];
class Param { value = 0; setTargetAtTime(v: number) { this.value = v; return this; } setValueAtTime(v: number) { this.value = v; return this; } linearRampToValueAtTime(v: number) { this.value = v; return this; } exponentialRampToValueAtTime(v: number) { this.value = v; return this; } cancelScheduledValues() { return this; } }
class Node {
  gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param(); delayTime = new Param(); playbackRate = new Param(); detune = new Param(); threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param();
  type = ''; loop = false; loopStart = 0; loopEnd = 0; buffer: { name?: string } | null = null; note: typeof played[number] | null = null;
  readonly into: Node[] = [];
  constructor(readonly context: unknown, readonly kind: string) {}
  connect(to: Node) { this.into.push(to); return to; } disconnect(to?: Node) { if (to) this.into.splice(0, Infinity, ...this.into.filter((n) => n !== to)); else this.into.length = 0; }
  start() { if (!this.buffer?.name) made++; else played.push(this.note = { name: this.buffer.name, end: Infinity, loop: this.loop, from: this }); }
  stop(t = 0) { if (this.note) this.note.end = Math.max(t, clock()); }
}
const clock = () => performance.now() / 1000;
const buffer = (length: number, sampleRate: number, name = '') => ({ name, length, sampleRate, duration: length / sampleRate, getChannelData: () => new Float32Array(name ? 8 : length), copyToChannel() {} });
/** A phone lets sound start only once a finger has come up again. */
let allowed = false;
class Speakers {
  state = 'suspended'; sampleRate = 48000; destination = {}; get currentTime() { return clock(); }
  async resume() { if (allowed) this.state = 'running'; } async suspend() { this.state = 'suspended'; }
  async decodeAudioData(mp3: ArrayBuffer) { const name = names.get(key(mp3)); if (!name) throw new Error('not one of ours'); return buffer(mp3.byteLength * 8, 32000, name); } // 32 kbps
  createBuffer(_: number, n: number, rate: number) { return buffer(n, rate); }
}
for (const n of ['Gain', 'BiquadFilter', 'StereoPanner', 'BufferSource', 'Oscillator', 'Delay', 'Convolver', 'DynamicsCompressor', 'WaveShaper']) (Speakers.prototype as unknown as Record<string, unknown>)[`create${n}`] = function (this: unknown) { return new Node(this, n); };

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
const page = globalThis as unknown as Record<string, unknown>;
const taps: [string, () => void][] = [];
page.window = { innerWidth: 800, innerHeight: 600, addEventListener: (k: string, f: () => void) => { taps.push([k, f]); }, AudioContext: Speakers, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t), setInterval: (f: () => void, ms: number) => setInterval(f, ms), clearInterval: (t: number) => clearInterval(t) };
page.document = { addEventListener() {} }; page.matchMedia = () => ({ matches: false }); page.OfflineAudioContext = Speakers;

const { sound } = await import('../../src/ui/sound'), { Game } = await import('../../src/sim/game'), { newGame } = await import('../../src/sim/state');
const clips = await import('../src/clips'), { foley, begun } = await import('../src/foley');
const [space, fire, recordings, body, noises, beds, music] = [await import('../src/space'), await import('../src/firenoise'), await import('../src/recordings'), await import('../src/bodysounds'), await import('../src/noises'), await import('../src/beds'), await import('../src/music')];
type Inside = import('../src/recordings').Inside; const s = sound as unknown as Inside;

const g = new Game(newGame('sound', 0, [])); g.s.inv = {};
/** So long in the game's own time: the sound looks round it every two seconds. */
const pass = async (secs: number, playing = true, view = {}) => { for (let t = 0; t < secs; t += 2) { s.update(g, playing, view); await vi.advanceTimersByTimeAsync(2000); } };
const day = (is: (w: string) => boolean) => { for (let d = 2; d < 120; d++) { g.s.minute = (d - 1) * 1440 + 12 * 60; if (is(g.climate.weather)) return; } throw new Error('no such day'); };
const since = (n: number) => played.slice(n).map((p) => clips.kindOf(p.name)), loops = () => [...new Set(played.filter((p) => p.end > clock() && p.loop).map((p) => p.name))];

afterAll(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('the sound of a run', () => {
  beforeAll(async () => {
    for (const k of ['sounds', 'foley']) for (const c of clips.unpack(file(k).buffer as ArrayBuffer)) names.set(key(c.mp3), c.name);
    vi.spyOn(Math, 'random').mockImplementation(() => 0.3);
    space.useSpace(); fire.useFireNoises(); recordings.useRecordings(); body.useBody(); noises.useNoises(); beds.useBeds(); music.useMusic();
    s.enabled = true;
  });
  const tap = (k: string) => { for (const [on, f] of taps) if (on === k) f(); };

  it('starts with the first tap of a finger, not the second', async () => {
    tap('pointerdown'); await vi.advanceTimersByTimeAsync(100); expect(s.ctx).toBeTruthy(); expect(s.ctx!.state).toBe('suspended');
    allowed = true; tap('pointerup'); await vi.advanceTimersByTimeAsync(100); expect(s.ctx!.state).toBe('running');
  });
  it('begins on the first file alone, beside a fire too (a run opened again), and what is still to come is made up', async () => {
    expect(clips.have('windlow')).toBe(true); expect(clips.have('pop1')).toBe(false);
    day((w) => w === 'clear'); const at = { x: Math.floor(g.s.x), y: Math.floor(g.s.y) };
    g.s.structures.push({ id: 900, type: 'campfire', ...at, progress: 9999, built: true, fuel: 200, lit: true, coals: 0 } as unknown as typeof g.s.structures[number]);
    await pass(12);
    expect(loops()).toEqual(expect.arrayContaining(['windlow', 'roar'])); expect(loops()).not.toContain('crackle');
    const was = made; s.crackle(); expect(made, 'a crackle of its own').toBeGreaterThan(was);
    const n = played.length; foley({ what: 'reach', job: 'berries' }); expect(since(n)).toEqual([]);
    // The blow of an axe is in the first file; the swish of it isn't.
    foley({ what: 'swing', job: 'fell', tool: 'axe' }); foley({ what: 'strike', job: 'fell', tool: 'axe' }); await vi.advanceTimersByTimeAsync(50); expect(since(n)).toEqual(['axe']);
  });
  it('has the crackle, and the rest, once the second file is in', async () => {
    letMore(); await vi.advanceTimersByTimeAsync(50); expect(clips.howMany()).toBe(names.size); await pass(12);
    expect(loops()).toEqual(expect.arrayContaining(['windlow', 'roar', 'crackle'])); expect(played.some((p) => clips.kindOf(p.name) === 'pop')).toBe(true);
  });
  it('has the wind rise and fall with the weather, all through the run', async () => {
    day((w) => w === 'blizzard' || w === 'wind'); await pass(40); const up = clips.going(); expect(up.windhigh ?? 0).toBeGreaterThan(0.4); expect(up.windlow ?? 0).toBeLessThan(0.2); expect(loops()).toContain('windhigh');
    day((w) => w === 'clear'); await pass(60); expect(clips.going().windhigh ?? 0).toBe(0); expect(clips.going().windlow).toBeGreaterThan(0.5); expect(loops()).not.toContain('windhigh');
    day((w) => w === 'rain'); await pass(12); expect(clips.going().rainleaf).toBeGreaterThan(0.5);
  });
  it('keeps the rides ready however long it has been, for they are asked for in the moment they start', async () => {
    await pass(200); await clips.ready(clips.takesOf('camera')); expect(clips.unpacked().n).toBeGreaterThan(3); for (const k of ['boat', 'heli', 'plane']) expect(clips.clipOf(k), k).toBeTruthy();
    const n = played.length, d = s.drone('plane')!; d.set(0.5, 0.2, 0.5); s.engine('heli', 4); expect(since(n)).toEqual(['plane', 'heli']); d.stop();
  });
  it('lets go of what has not been heard for a while', async () => {
    await clips.ready(['geese', 'moosebull1', 'treefall']); expect(clips.clipOf('treefall')).toBeTruthy(); const n = clips.unpacked().n; await pass(200); await clips.ready(clips.takesOf('sled')); await pass(4); expect(clips.unpacked().n).toBeLessThan(n + 3); expect(clips.unpacked().mb).toBeLessThan(26);
    expect(clips.clipOf('treefall')).toBeUndefined();
  });
  it('says nothing, and no error, for a recording that is not there', async () => {
    const n = played.length; clips.play(s.ctx!, 'nothing-like-it', s.fx, 0); expect(clips.rec('nothing-like-it')).toBe(false); expect(clips.bed('nothing-like-it', 1, { to: s.fx })).toBe(false); expect(clips.goRound('nothing-like-it', s.fx)).toBeNull();
    await vi.advanceTimersByTimeAsync(50); expect(since(n).filter((k) => k !== 'pop')).toEqual([]); // the fire goes on
  });
  it('dies away when the run is over, and all of it is let go', async () => {
    expect(loops().length).toBeGreaterThan(3); s.silence(); await vi.advanceTimersByTimeAsync(20_000); expect(clips.going()).toEqual({}); expect(loops()).toEqual([]);
    await pass(6); expect(loops()).toContain('windlow'); // and the next one has it again
  });
});

describe('a job, as it is heard', () => {
  const hear = async (f: () => void, secs = 0.05) => { await vi.advanceTimersByTimeAsync(3000); const n = played.length; f(); await vi.advanceTimersByTimeAsync(secs * 1000); return since(n).filter((k) => k !== 'pop'); };
  const a = (id: string, label = '') => ({ id, label }) as Parameters<typeof begun>[0];
  it('is the swish of the axe and then its bite in the wood, one of each to a blow', async () => {
    expect(await hear(() => foley({ what: 'swing', job: 'fell', tool: 'axe' }))).toEqual(['swish']);
    expect((await hear(() => foley({ what: 'strike', job: 'fell', tool: 'axe', edge: 90 }))).filter((k) => k !== 'bough')).toEqual(['tree']);
    expect(await hear(() => foley({ what: 'strike', job: 'nothing-like-it' }))).toEqual([]);
  });
  it('is heard once at a time: a recording, or the made-up sound where there is none, and never both', async () => {
    const work = vi.spyOn(s, 'work');
    foley({ what: 'strike', job: 'fell', tool: 'axe' }); foley({ what: 'push', job: 'fell', tool: 'saw' }); foley({ what: 'swing', job: 'fish' }); expect(work).not.toHaveBeenCalled();
    const { takesOf } = clips, gone = ['axe', 'tree'].flatMap((k) => takesOf(k).splice(0).map((n) => [k, n] as const)); // as if they couldn't be read
    foley({ what: 'strike', job: 'fell', tool: 'axe', edge: 40 }); expect(work.mock.calls).toEqual([['axe', 40]]);
    for (const [k, n] of gone) takesOf(k).push(n); work.mockRestore();
  });
  it('rings back off the trees when it is loud, and lets the echo rest when it is not: that is most of what the sound costs a phone', async () => {
    const rings = (n: Node, seen = new Set<Node>()): boolean => n.kind === 'Convolver' || (!seen.has(n) && !!seen.add(n) && (n.into ?? []).some((to) => rings(to, seen)));
    const last = (kind: string) => rings(played.filter((p) => clips.kindOf(p.name) === kind).at(-1)!.from);
    expect(await hear(() => foley({ what: 'strike', job: 'fell', tool: 'axe', edge: 90 }))).toContain('tree'); expect(last('tree')).toBe(true);
    expect((await hear(() => s.step('forest'))).length).toBeGreaterThan(0); expect(last('leaf')).toBe(false);
    // Told where your hands are, it's still you; and across the clearing it comes to you by way of the trees.
    for (const [off, far] of [[0.4, false], [6, true]] as const) { expect(await hear(() => clips.rec('cloth', { gain: 0.05, at: { x: g.s.x + off, y: g.s.y } }))).toEqual(['cloth']); expect(last('cloth'), `${off}`).toBe(far); }
    expect(await hear(() => foley({ what: 'push', job: 'fell', tool: 'saw' }))).toContain('sawpush'); expect(played.filter((p) => p.loop && p.end > clock()).some((p) => rings(p.from))).toBe(false);
  });
  it('has no pot in it when you have no pot', async () => {
    const { kit } = g.s; g.s.kit = []; expect(g.has('pot')).toBe(false);
    begun(a('cook'), g, 2, 'kneel'); expect(await hear(() => foley({ what: 'place', job: 'cook' }))).toEqual([]);
    g.s.kit = ['pot']; expect(g.has('pot')).toBe(true); begun(a('cook'), g, 2, 'kneel'); expect(await hear(() => foley({ what: 'place', job: 'cook' }))).toContain('pot');
    g.s.kit = kit;
  });
  it('is heard though it is not drawn, at a pace of its own', async () => {
    const pound = await hear(() => begun(a('pound'), g, 4, null), 4); expect(pound.filter((k) => k === 'chopboard').length).toBeGreaterThanOrEqual(2);
    expect(await hear(() => begun(a('pound'), g, 4, 'kneel'), 4)).not.toContain('chopboard'); // drawn, it's heard by its strokes
  });
  it('is chewing when you eat, but for what is frozen hard: that is gnawed at, and has its own sound', async () => {
    expect(await hear(() => begun(a('eat', 'Eat meat'), g, 2), 2)).toContain('chew');
    const { RESOURCES } = await import('../../src/sim/data'), { FREEZES, frozen } = await import('../../src/sim/frozen'), fires = g.s.structures; g.s.structures = [];
    const k = FREEZES[0]; g.s.frost = 1; expect(frozen(g, k)).toBe(true);
    expect(await hear(() => begun(a('eat', `Eat ${RESOURCES[k].name.toLowerCase()}`), g, 2), 2)).toEqual([]); g.s.structures = fires; g.s.frost = 0;
  });
});
