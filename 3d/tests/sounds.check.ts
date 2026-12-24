import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// Sound asks the page a few things as it is made; there is no page here.
const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { AMB, CALLS, DRIP, FIELDS, METHODS, dripOutside, unpack } = await import('../src/recordings');
const { sound } = await import('../../src/ui/sound');

const file = (p: string) => readFileSync(new URL(p, import.meta.url));
const plan = JSON.parse(file('../art/sounds.json').toString()) as { from: Record<string, string>; clips: { name: string; from: string; loop?: number }[] };
const raw = file('../src/art/sounds.bin'), clips = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);

describe('the recorded sounds', () => {
  it('are the ones sounds.json lists, each a whole MP3, and small enough for a phone', () => {
    expect(clips.map((c) => c.name)).toEqual(plan.clips.map((c) => c.name));
    for (const c of clips) { const b = new Uint8Array(c.mp3); expect(b[0] === 0xff && (b[1] & 0xe0) === 0xe0, c.name).toBe(true); }
    expect(raw.length).toBeLessThan(1_000_000);
  });
  it('has every recording the game asks for', () => {
    const have = new Set(clips.map((c) => c.name)), code = file('../src/recordings.ts').toString();
    for (const t of [...Object.values(AMB), ...Object.values(CALLS)]) for (const n of t!.of) expect(have.has(n), n).toBe(true);
    for (const [, n] of code.matchAll(/(?:play|round)\((?:s\.)?ctx!?, '(\w+)'/g)) expect(have.has(n), n).toBe(true);
    for (const [, list] of code.matchAll(/pick\(\[([^\]]+)\]\)/g)) for (const n of list.split(',')) expect(have.has(n.trim().slice(1, -1)), n).toBe(true);
    for (let i = 1; i <= 10; i++) expect(have.has(`snow${i}`)).toBe(true);
    for (const n of ['boat', 'heli', 'plane']) expect(clips.find((c) => c.name === n)?.loop, n).toBeTruthy();
  });
  it('are all credited, and all from the Park Service or fetched by hand', () => {
    const credits = file('../art/CREDITS.md').toString();
    for (const c of plan.clips) expect(plan.from[c.from], c.name).toMatch(/^(by hand\/\w+\.wav|(legacy\/mp3\/(nri|imr)\/avElement|audiovideo)\/[\w-]+\.mp3)$/);
    for (const p of Object.values(plan.from)) expect(credits).toContain(p.split('/').pop());
  });
  it('still fits the shared sound code it reaches into', () => {
    const s = sound as unknown as Record<string, unknown>, src = file('../../src/ui/sound.ts').toString();
    for (const m of METHODS) expect(typeof s[m], m).toBe('function');
    for (const f of FIELDS) expect(f in s, f).toBe(true);
    for (const n of ['fx', 'amb', 'gust', 'fireOut', 'fxWorld', 'windFilter', 'windGain', 'rainGain', 'roarGain']) expect(src).toMatch(new RegExp(`this\\.${n} = `));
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
