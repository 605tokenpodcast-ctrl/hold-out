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

let made = 0; // sounds worked out in code: only some of them have a name (grains.ts)
const small: { name: string; at: number; end: number; loop: boolean; from: Node }[] = [];
const played: { name: string; end: number; loop: boolean; from: Node }[] = [];
class Param { value = 0; setTargetAtTime(v: number) { this.value = v; return this; } setValueAtTime(v: number) { this.value = v; return this; } linearRampToValueAtTime(v: number) { this.value = v; return this; } exponentialRampToValueAtTime(v: number) { this.value = v; return this; } cancelScheduledValues() { return this; } }
class Node {
  gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param(); delayTime = new Param(); playbackRate = new Param(); detune = new Param(); threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param();
  type = ''; loop = false; loopStart = 0; loopEnd = 0; buffer: { name?: string } | null = null; note: { end: number } | null = null;
  readonly into: Node[] = [];
  constructor(readonly context: unknown, readonly kind: string) {}
  connect(to: Node) { this.into.push(to); return to; } disconnect(to?: Node) { if (to) this.into.splice(0, Infinity, ...this.into.filter((n) => n !== to)); else this.into.length = 0; }
  start(at = 0) { const own = !this.buffer?.name && nameOf(this.buffer); if (own) { const n = { name: own, at: Math.max(at, clock()), end: Infinity, loop: this.loop, from: this as Node }; small.push(n); this.note = n; } if (!this.buffer?.name) made++; else { const n = { name: this.buffer.name, end: Infinity, loop: this.loop, from: this as Node }; played.push(n); this.note = n; } }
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
const { nameOf } = await import('../src/grains'), { rand } = await import('../src/kit'), { Tile } = await import('../../src/sim/world');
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

describe('what is made in code for a place', () => {
  type Structure = typeof g.s.structures[number];
  const has = (type: string, more = {}, dx = 0) => ({ id: 950 + dx, type, x: Math.floor(g.s.x) + dx, y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, wear: 0, ...more }) as unknown as Structure;
  const stand = (is: (forest: number, water: number, x: number, y: number) => boolean) => {
    for (let y = 8; y < g.world.h - 8; y++) for (let x = 8; x < g.world.w - 8; x++) {
      let forest = 0, water = 0, n = 0; for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 2) { const t = g.tileAt(x + dx, y + dy); n++; if (t === Tile.Forest) forest++; if (t === Tile.Water || t === Tile.Deep) water++; }
      if (is(forest / n, water / n, x, y)) { g.s.x = x + 0.5; g.s.y = y + 0.5; return; }
    }
    throw new Error('no such place');
  };
  const onIce = () => stand((_, w) => w === 1), inWoods = () => stand((f) => f > 0.9), ashore = () => stand((_, w, x, y) => w > 0.2 && g.tileAt(x, y) !== Tile.Water && g.tileAt(x, y) !== Tile.Deep && g.tileAt(x, y - 1) === Tile.Water);
  const wet = (t: number) => t === Tile.Water || t === Tile.Deep;
  /** Some day of this weather between those of the season, at this hour. */
  const when = (is: (w: string) => boolean, from: number, to: number, hour = 12) => { for (let seed = 1; seed < 60; seed++) for (let d = 1; d < 90; d++) { g.s.seed = seed; g.s.minute = d * 1440 + hour * 60; if (g.season >= from && g.season < to && is(g.climate.weather)) return; } throw new Error('no such day'); };
  /** What of it began since, and what of it goes on. */
  const heard = async (secs: number, kind: RegExp, view = {}, each = () => {}, every = 2) => { const n = small.length; for (let t = 0; t < secs; t += every) { each(); s.update(g, true, view); for (let i = 0; i < every * 10; i++) { space.ears(g.s.x, g.s.y); await vi.advanceTimersByTimeAsync(100); } } return small.slice(n).filter((p) => kind.test(p.name)).map(({ name, at }) => ({ name, at })); };
  const on = (kind: RegExp) => small.filter((p) => p.loop && p.end > clock() && kind.test(p.name)).length;
  const to = (n: Node, end: unknown, seen = new Set<Node>()): boolean => n === end || (!seen.has(n) && !!seen.add(n) && (n.into ?? []).some((m) => to(m, end, seen)));
  const windy = (w: string) => w === 'wind', storm = (w: string) => w === 'blizzard', still = (w: string) => w === 'clear' || w === 'overcast';
  beforeAll(() => { s.silence(); g.s.structures = []; vi.spyOn(Math, 'random').mockImplementation(rand(11)); });

  it('is a gust over the ice: from the east, past you, and gone downwind before the next', async () => {
    when(windy, 40, 90); onIce(); const at: number[][] = []; let was = small.length, gone = { x: 0 };
    for (let i = 0; i < 900; i++) {
      if (i % 20 === 0) s.update(g, true, {}); space.ears(g.s.x, g.s.y); await vi.advanceTimersByTimeAsync(100);
      const begun = small.slice(was).some((p) => p.name.startsWith('snow')); was = small.length; if (begun) { at.push([]); gone = space.whereabouts().at(-1)!.at; } at.at(-1)?.push(gone.x - g.s.x);
    }
    expect(at.length).toBeGreaterThan(2); expect(at.length).toBeLessThan(14);
    for (const xs of at.slice(0, -1)) { expect(xs[0]).toBeGreaterThan(8); expect(Math.min(...xs)).toBeLessThan(-6); }
    const times = small.filter((p) => p.name.startsWith('snow')).map((p) => p.at); for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThan(5);
    expect((await heard(60, /^(air|snow)/, { inside: true }))).toEqual([]);
  });
  it('leaves the woods their own gusts, and no snow is driven where none lies', async () => {
    when(windy, 40, 90); inWoods(); const n = played.length; expect(await heard(90, /^(air|snow)/)).toEqual([]); expect(since(n)).toContain('gust');
    when(windy, 1, 10); onIce(); const air = await heard(90, /^(air|snow)/); expect(air.length).toBeGreaterThan(1); expect(air.every((p) => p.name.startsWith('air'))).toBe(true);
  });
  it('is a tarp that flutters in the wind, over you or off to one side, and hangs still in a calm', async () => {
    when(storm, 14, 90); inWoods(); g.s.structures = [has('leanto')]; const own = await heard(80, /^tarp/);
    expect(on(/^tarp-loose/)).toBe(1); expect(own.some((p) => p.name === 'tarp-cracks')).toBe(true); const over = small.filter((p) => p.name === 'tarp-loose').at(-1)!; expect(to(over.from, s.amb)).toBe(true); expect(to(over.from, (s as unknown as { ambWorld: Node }).ambWorld)).toBe(false);
    g.s.structures = [has('leanto', {}, 5)]; await heard(8, /^tarp/); expect(on(/^tarp/)).toBe(1); expect(to(small.filter((p) => p.name === 'tarp-loose').at(-1)!.from, (s as unknown as { ambWorld: Node }).ambWorld)).toBe(true);
    when(still, 14, 90); await heard(30, /^tarp/); expect(on(/^tarp/)).toBe(0);
  });
  it('tells a lashed tarp from a loose one, and a roof that has none from one that has', async () => {
    when(storm, 14, 90); inWoods(); const inside = { inside: true };
    g.s.structures = [has('aframe', { tarped: true, lashed: true })]; const own = await heard(80, /^tarp/, inside); expect(on(/^tarp-taut/)).toBe(1); expect(on(/^tarp-loose/)).toBe(0);
    g.s.structures = [has('debris', { tarped: true })]; const loose = await heard(80, /^tarp/, inside); expect(on(/^tarp-loose/)).toBe(1); expect(on(/^tarp-taut/)).toBe(0); const n = (l: typeof own) => l.filter((p) => p.name === 'tarp-cracks').length; expect(n(loose)).toBeGreaterThan(n(own));
    for (const bare of [[has('aframe')], [has('cabin'), has('leanto', {}, 3)]]) { g.s.structures = bare; await heard(12, /^tarp/, inside); expect(on(/^tarp/)).toBe(0); }
  });
  it('is the logs of a cabin ticking when a fire is lit in the cold, and still again once they are warm', async () => {
    when(still, 40, 90, 20); inWoods(); const fire = has('campfire', { id: 990 }), room = { inside: true }; g.s.structures = [has('cabin'), fire]; const live = () => { g.s.minute += 2.8; };
    expect(await heard(60, /^log/, room, live)).toEqual([]); (fire as { fuel: number }).fuel = 400;
    const first = await heard(60, /^log/, room, live), then = await heard(200, /^log/, room, live), last = await heard(60, /^log-ticks/, room, live);
    expect(first.length).toBeGreaterThan(2); expect(first.length).toBeLessThan(30); expect(first.every((p) => p.name === 'log-ticks')).toBe(true); expect(last.length).toBeLessThan(first.length / 2); expect(then.length).toBeLessThan(40);
  });
  it('is a wall cracking now and then as the hearth dies on a bitter night, and never on a mild one', async () => {
    const room = { inside: true }, night = async (from: number, to: number, cold: (air: number) => boolean) => { let day = from; do { when(still, day++, to, 22); } while (!cold(g.air)); inWoods(); s.silence(); g.s.structures = [has('cabin', { warmUntil: g.s.minute + 300 }), has('campfire', { id: 990 })]; return heard(200, /^log/, room, () => { g.s.minute += 2.8; }); };
    const bitter = await night(40, 90, (air) => air < -5); expect(bitter.length).toBeGreaterThan(0); expect(bitter.length).toBeLessThan(12); expect(bitter.every((p) => p.name === 'log-cracks')).toBe(true); expect(await night(1, 12, (air) => air > 25)).toEqual([]);
  });
  it('has nothing saved up after a sleep, a load or a walk outside', async () => {
    when(still, 40, 90, 20); inWoods(); const fire = has('campfire', { id: 990, fuel: 400 }), room = { inside: true }; g.s.structures = [has('cabin'), fire]; await heard(20, /^log/, room);
    (fire as { fuel: number }).fuel = 0; g.s.structures[0].warmUntil = g.s.minute + 300; g.s.minute += 600; expect((await heard(10, /^log/, room)).length).toBeLessThan(2);
    s.silence(); (fire as { fuel: number }).fuel = 400; expect(await heard(10, /^log/, room)).toEqual([]);
    await heard(30, /^log/); expect((await heard(6, /^log/, room)).length).toBeLessThan(2); expect(await heard(20, /^log/)).toEqual([]);
  });
  it('is skim ice at the shore while the lake skins over: more in a wind, none once it is hard, and none under your feet', async () => {
    g.s.structures = []; ashore(); when(windy, 20, 22); const wind = await heard(60, /^tinkles/); expect(wind.length).toBeGreaterThan(5); expect(on(/^slush/)).toBe(1);
    const often = await heard(60, /^tinkles/, {}, undefined, 0.5); expect(often.length, 'looked at oftener').toBeLessThan(wind.length * 1.7); expect(often.length).toBeGreaterThan(wind.length / 1.7);
    when(still, 20, 22); expect((await heard(60, /^tinkles/)).length).toBeLessThan(wind.length / 2);
    for (const [from, to] of [[1, 15], [27, 90]]) { when(windy, from, to); await heard(20, /^x/); expect(await heard(30, /^tinkles/)).toEqual([]); expect(on(/^slush/)).toBe(0); }
    when(windy, 22, 27); onIce(); expect(wet(g.tileAt(g.tx, g.ty))).toBe(true); await heard(10, /^x/); expect(await heard(40, /^(tinkles|slush)/)).toEqual([]); expect(on(/^slush/)).toBe(0);
  });
  it('waits for nothing while the sound is asleep, and dies away with the run', async () => {
    when(storm, 14, 90); inWoods(); g.s.structures = [has('leanto')]; await heard(20, /^tarp/); expect(on(/^tarp/)).toBe(1); const ctx = s.ctx as unknown as { state: string };
    ctx.state = 'suspended'; const n = small.length; await heard(60, /./); expect(small.length).toBe(n); ctx.state = 'running'; expect((await heard(2, /^(air|snow|log|tinkles)/)).length).toBeLessThan(3);
    s.silence(); await vi.advanceTimersByTimeAsync(8000); expect(on(/./)).toBe(0);
  });
});
