import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POSE_FRAMES, workFor } from '../../src/game/work-look';

const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { JOBS, familyOf, foley, momentAt } = await import('../src/foley');
const { knifeWork } = await import('../src/huntnoises');
const { begins } = await import('../src/clips');
const { handWork } = await import('../src/handwork');

const file = (p: string) => readFileSync(new URL(p, import.meta.url)).toString();
/** Every job the rules have, by its id in the code. */
const ids = [...new Set(['camp', 'fire', 'food', 'game', 'hides', 'hunting', 'carcass', 'carving', 'country', 'deep-winter', 'flue', 'frozen', 'load', 'medical', 'mind', 'quinzhee', 'tinder', 'toboggan', 'trapline', 'wear', 'wild-days', 'wildlife', 'winter', 'winter-days', 'wood', 'camera'].flatMap((f) => [...file(`../../src/sim/${f}.ts`).matchAll(/\bact\('([a-z-]+)'/g)].map((m) => m[1])))];

describe('what your hands are heard doing', () => {
  it('has a sound for every job that is shown being done', () => {
    expect(ids.length).toBeGreaterThan(80);
    // Heard some other way: at the fire's own timing (deeds.ts), in the hunt (stalk.ts), or silent on purpose.
    const other = new Set(['hunt', 'sling', 'bbow', 'call', 'sweep', 'wait', 'door', 'wolfkill', 'gutpile']);
    // Not drawn, and heard as a whole (begun), by the words of it, or not at all.
    const whole = new Set(['write', 'cards', 'harmonica', 'talk', 'lamp', 'sleep', 'tucked', 'coat', 'photo', 'render', 'eat', 'drink']);
    const bad: string[] = [];
    for (const id of ids) {
      if (other.has(id)) continue;
      for (const tool of id === 'fell' || id === 'snag' ? ['axe', 'saw', 'hatchet'] : [undefined]) {
        const { work } = handWork(id, tool, () => true);
        if (!work) { const f = familyOf(id, tool); if (!whole.has(id) && !(f && Array.isArray(JOBS[f].place ?? JOBS[f].pull ?? JOBS[f].reach))) bad.push(`${id}: not drawn, and not heard`); continue; }
        const moments = Array.from({ length: POSE_FRAMES }, (_, f) => momentAt(work, f)).filter((m) => m !== null); if (!moments.length) bad.push(`${id}: no beat`);
        if (knifeWork(id)) continue;
        const f = familyOf(id, tool); if (!f || !JOBS[f] || !moments.some((m) => JOBS[f][m])) bad.push(`${id} (${f}): ${moments}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('swings before it strikes, and saws both ways', () => {
    const axe = workFor('fell', 'axe')!, saw = workFor('fell', 'saw')!, of = (w: typeof axe) => [0, 1, 2, 3].map((f) => momentAt(w, f));
    expect(of(axe)).toEqual([null, 'swing', 'strike', 'free']); expect(of(saw)).toEqual(['push', null, 'pull', null]); expect(of(workFor('sharpen')!)).toEqual([null, 'push', null, 'pull']);
    expect(of(workFor('work')!)).toEqual([null, null, 'strike', null]); expect(of(workFor('fuel-log')!)).toEqual([null, null, 'place', null]);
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
