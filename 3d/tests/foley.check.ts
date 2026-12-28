import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTS, actFor } from '../src/acts/index';
import { saysOf } from '../src/acts';

const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { JOBS, familyOf, foley, loudOf } = await import('../src/foley');
const { knifeWork } = await import('../src/huntnoises');
const { begins, kindOf, unpack } = await import('../src/clips');

const file = (p: string) => readFileSync(new URL(p, import.meta.url)).toString();
/** Every job the rules have, by its id in the code. */
const ids = [...new Set(['camp', 'fire', 'food', 'game', 'hides', 'hunting', 'carcass', 'carving', 'country', 'deep-winter', 'flue', 'frozen', 'load', 'medical', 'mind', 'quinzhee', 'tinder', 'toboggan', 'trapline', 'wear', 'wild-days', 'wildlife', 'winter', 'winter-days', 'wood', 'camera'].flatMap((f) => [...file(`../../src/sim/${f}.ts`).matchAll(/\bact\('([a-z-]+)'/g)].map((m) => m[1])))];

describe('what your hands are heard doing', () => {
  it('has a sound for every job that is shown being done, at the moments of its own movement', () => {
    expect(ids.length).toBeGreaterThan(80);
    // Heard some other way: at the fire's own timing (deeds.ts), as it shuts (noises.ts), by how hard it's frozen (gearsounds.ts), or it's only waiting.
    const other = new Set(['sweep', 'choke', 'damp', 'door', 'wolfkill', 'wait']), bad = new Set<string>();
    for (const id of ids) if (!other.has(id)) for (const tool of id === 'fell' || id === 'snag' ? ['axe', 'saw', 'hatchet'] : [undefined]) for (const all of [false, true]) for (const inside of [false, true]) {
      const name = actFor({ id, tool, label: '', inside, has: () => all }); if (!name) { bad.add(`${id}: not shown`); continue; } if (name === 'busy') continue;
      const act = ACTS[name], beats = [...(act.start ?? []), ...(act.beats ?? []), ...(act.end ?? [])], f = familyOf(id, tool);
      if (!beats.length) bad.add(`${id} (${name}): no moments`); else if (!knifeWork(id) && !beats.some((b) => b.say || f && JOBS[f][b.what])) bad.add(`${id} (${f}, ${name}): ${beats.map((b) => b.what)}`);
    }
    expect([...bad]).toEqual([]);
  });
  it('asks only for recordings there are', () => {
    const there = new Set(['sounds', 'foley'].flatMap((k) => { const b = readFileSync(new URL(`../src/art/${k}.bin`, import.meta.url)); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer).map((c) => kindOf(c.name)); }));
    expect(there.size).toBeGreaterThan(80); expect(Object.entries(ACTS).flatMap(([n, a]) => saysOf(a).filter((k) => !there.has(k) || !loudOf(k)).map((k) => `${n}: ${k}`))).toEqual([]);
  });
  it('swings before it strikes, and saws both ways', () => {
    const of = (n: string) => (ACTS[n].beats ?? []).map((b) => b.what); expect(of('fell-axe').indexOf('swing')).toBeGreaterThanOrEqual(0); expect(of('fell-axe').indexOf('swing')).toBeLessThan(of('fell-axe').indexOf('strike')); expect(of('fell-saw')).toEqual(expect.arrayContaining(['push', 'pull']));
  });
  it('is silent, and no error, for what it does not know, or with the sound off', () => {
    expect(() => { foley({ what: 'strike', job: 'nothing-like-it' }); foley({ what: 'strike', job: 'fell', tool: 'axe' }); foley({ what: 'shift', job: 'fell' }); }).not.toThrow();
  });
});
describe('a recording', () => {
  it('is played from where its sound begins, not from the silence an MP3 puts before it', () => {
    const d = new Float32Array(3200); for (let i = 1376; i < 2500; i++) d[i] = 0.5; d[200] = 0.004;
    expect(begins({ sampleRate: 32000, getChannelData: () => d })).toBeCloseTo(0.04, 3);
  });
});
