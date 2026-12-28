import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// Sound asks the page a few things as it is made; there is no page here.
const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { AMB, CALLS, DRIP, FIELDS, METHODS, dripOutside } = await import('../src/recordings');
const { unpack } = await import('../src/clips');
const { sound } = await import('../../src/ui/sound');

const { JOBS } = await import('../src/foley');
const { OWN } = await import('../src/bodysounds');
const { GROUND } = await import('../src/recordings');
const { kindOf } = await import('../src/clips');

const file = (p: string) => readFileSync(new URL(p, import.meta.url));
type Plan = { from: Record<string, string>; clips: { name: string; from: string; loop?: number }[] };
const bin = (k: string) => { const raw = file(`../src/art/${k}.bin`); return { plan: JSON.parse(file(`../art/${k}.json`).toString()) as Plan, size: raw.length, clips: unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer) }; };
const bins = [bin('sounds'), bin('foley')], clips = bins.flatMap((b) => b.clips), names = new Set(clips.map((c) => c.name)), kinds = new Set(clips.map((c) => kindOf(c.name)));

describe('the recorded sounds', () => {
  it('are the ones the two lists say, each a whole MP3, no name twice, and small enough for a phone', () => {
    for (const { plan, clips } of bins) { expect(clips.map((c) => c.name)).toEqual(plan.clips.map((c) => c.name)); for (const c of clips) expect(!!c.loop, c.name).toBe(!!plan.clips.find((p) => p.name === c.name)!.loop); }
    for (const c of clips) { const b = new Uint8Array(c.mp3); expect(b[0] === 0xff && (b[1] & 0xe0) === 0xe0, c.name).toBe(true); }
    expect(names.size).toBe(clips.length);
    expect(bins[0].size).toBeLessThan(800_000); expect(bins[1].size).toBeLessThan(2_100_000);
  });
  it('has every recording the game asks for, and none that it never plays', () => {
    const code = ['recordings', 'beds', 'foley', 'bodysounds', 'noises', 'gearsounds', 'huntnoises', 'firenoise', 'stalk', 'clips'].map((f) => file(`../src/${f}.ts`).toString()).join('\n');
    const asked = new Set<string>();
    for (const t of [...Object.values(AMB), ...Object.values(CALLS)]) for (const n of t!.of) asked.add(n);
    for (const G of Object.values(GROUND)) for (const o of [G!, ...G!.also ?? []]) asked.add(o.of);
    for (const f of Object.values(JOBS)) for (const list of Object.values(f)) if (Array.isArray(list)) for (const o of list) asked.add(o.of);
    for (const [, n] of code.replace(/\bbed\('(roar|howl)', F/g, '').matchAll(/\b(?:rec|bed|goRound|another|takesOf|have|kindFor)\('(\w+)'/g)) asked.add(kindOf(n));
    for (const [, n] of code.matchAll(/\bof: '(\w+)'/g)) asked.add(n);
    expect(asked.size).toBeGreaterThan(120);
    expect([...asked].filter((k) => !kinds.has(k))).toEqual([]);
    expect([...kinds].filter((k) => !new RegExp(`'${k}\\d*'`).test(code))).toEqual([]);
    for (const [, n] of code.matchAll(/(?:play|round)\((?:s\.)?ctx!?, '(\w+)'/g)) expect(names.has(n), n).toBe(true);
    for (const n of ['boat', 'heli', 'plane', 'crackle', 'windlow', 'windmid', 'windhigh', 'windopen', 'windin', 'rainleaf', 'raintarp', 'rainroof', 'sleet', 'lap', 'waves', 'creek']) expect(clips.find((c) => c.name === n)?.loop, n).toBeTruthy();
  });
  it('has more than one take of what is heard again and again', () => {
    const takes = (k: string) => clips.filter((c) => kindOf(c.name) === k).length;
    for (const k of ['leaf', 'grass', 'dirt', 'rock', 'bog', 'ice', 'cold', 'deep', 'crust', 'board', 'snow']) expect(takes(k), k).toBeGreaterThanOrEqual(4);
    for (const k of ['tree', 'chop', 'sawpush', 'sawpull', 'pop', 'bough', 'whittle', 'breath', 'peg']) expect(takes(k), k).toBeGreaterThanOrEqual(3);
  });
  it('are all credited, and all from the Park Service, the Internet Archive or fetched by hand', () => {
    const credits = [file('../art/CREDITS.md').toString(), file('../art/CREDITS-foley.md').toString()], given = file('../public/third-party.txt').toString();
    bins.forEach(({ plan }, i) => {
      for (const c of plan.clips) expect(plan.from[c.from], c.name).toMatch(/^(by hand\/\w+\.wav|(legacy\/mp3\/(nri|imr)\/avElement|audiovideo)\/[\w-]+\.mp3|ia:[\w.-]+\/.+\.(mp3|flac|wav|ogg|aiff?))$/);
      for (const p of Object.values(plan.from)) expect(credits[i]).toContain(p.split('/').pop());
    });
    const told = new Set(credits[1].split('\n').filter((l) => l.startsWith('| `')).flatMap((l) => [...l.split(' | ')[0].matchAll(/`(\w+)`/g)].map((m) => m[1]))); expect([...told].sort()).toEqual([...new Set(bins[1].plan.clips.map((c) => kindOf(c.name)))].sort());
    // The ones that ask for credit get it where a player can read it.
    const asks = credits[1].split('\n').filter((l) => l.endsWith('| CC BY 3.0 |')); expect(asks.length).toBe(10);
    for (const l of asks) { const [, page] = l.match(/\((https:\/\/archive\.org\/details\/[\w-]+)\)/)!, by = l.split(' | ')[2]; expect(given).toContain(page); expect(given).toContain(`by ${by}`); }
  });
  it('still fits the shared sound code it reaches into', () => {
    const s = sound as unknown as Record<string, unknown>, src = file('../../src/ui/sound.ts').toString();
    for (const m of [...METHODS, ...OWN, 'drops', 'work', 'call']) expect(typeof s[m], m).toBe('function');
    for (const f of FIELDS) expect(f in s, f).toBe(true);
    for (const n of ['fx', 'amb', 'gust', 'fireOut', 'fxWorld', 'windFilter', 'windGain', 'rainGain', 'roarGain', 'hushGain', 'ambWorld']) expect(src).toMatch(new RegExp(`this\\.${n} = `));
  });
  it('#207: ticks for a drop outside more softly than the drip through a roof, and only with the sound on', () => {
    const peaks: number[] = [], node = () => ({ connect: (n: unknown) => n, start() {}, stop() {}, type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, gain: { setValueAtTime() {}, linearRampToValueAtTime: (v: number) => peaks.push(v), exponentialRampToValueAtTime() {} } });
    vi.stubGlobal('window', { setTimeout() {} });
    const s = sound as unknown as Record<string, unknown>, was = { ctx: s.ctx, enabled: s.enabled, place: s.place };
    Object.assign(s, { ctx: { state: 'running', currentTime: 0, createOscillator: node, createGain: node }, enabled: true, place: () => node() });
    dripOutside({ x: 0, y: 0 }); expect(peaks).toHaveLength(1); expect(peaks[0]).toBeLessThanOrEqual(DRIP); expect(DRIP).toBeLessThan(0.09 / 2);
    s.enabled = false; dripOutside({ x: 0, y: 0 }); expect(peaks).toHaveLength(1);
    Object.assign(s, was); vi.unstubAllGlobals();
  });
});
