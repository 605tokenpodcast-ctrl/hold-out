import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dayClimate, sunTimes } from '../../src/sim/climate';

// Sound asks the page a few things as it is made; there is no page here.
const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { due, DAWN_GAP, STORM_GAP } = await import('../src/music');
const { unpack } = await import('../src/recordings');

const file = (p: string) => readFileSync(new URL(p, import.meta.url));
const at = (seed: number, day: number, hour: number) => ({ day, hour, sky: '' as const, s: { seed } });
/** Every piece a 60-day run would have, looked for each quarter hour awake (6 to 22). */
const run = (seed: number) => {
  const p = { seed, dawn: 0, storm: 0 }, had: { cue: 'dawn' | 'storm'; day: number; hour: number }[] = [];
  for (let day = 1; day <= 60; day++) for (let hour = day === 1 ? 8 : 6; hour < 22; hour += 0.25) {
    const cue = due(at(seed, day, hour), p);
    if (cue) { p[cue] = day; had.push({ cue, day, hour }); }
  }
  return had;
};
const runs = Array.from({ length: 40 }, (_, i) => run(1000 + i * 77));

describe('the music', () => {
  it('is three whole MP3s, small enough for a phone, with their notices', () => {
    const raw = file('../src/art/music.bin'), clips = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
    expect(clips.map((c) => c.name)).toEqual(['dawn', 'storm', 'end']);
    for (const c of clips) { const b = new Uint8Array(c.mp3); expect(b[0] === 0xff && (b[1] & 0xe0) === 0xe0, c.name).toBe(true); }
    expect(raw.length).toBeLessThan(1_400_000);
    expect(file('../public/third-party.txt').toString()).toContain('S. Christian Collins');
  });
  it('plays on the first morning, then only now and then, soon after first light on a fair day', () => {
    for (const [i, had] of runs.entries()) {
      const dawns = had.filter((h) => h.cue === 'dawn');
      expect(dawns[0].day).toBe(1);
      for (let k = 1; k < dawns.length; k++) {
        const { day, hour } = dawns[k];
        expect(day - dawns[k - 1].day).toBeGreaterThanOrEqual(DAWN_GAP[0]);
        expect(['clear', 'overcast', 'snow']).toContain(dayClimate(1000 + i * 77, day).weather);
        expect(Math.abs(hour - sunTimes(day).rise)).toBeLessThan(2);
      }
      expect(dawns.length).toBeGreaterThan(5); expect(dawns.length).toBeLessThan(13);
    }
  });
  it('plays once as a blizzard sets in, however many days it lasts', () => {
    let storms = 0;
    for (const [i, had] of runs.entries()) {
      const days = had.filter((h) => h.cue === 'storm').map((h) => h.day); storms += days.length;
      for (const [k, day] of days.entries()) {
        expect(dayClimate(1000 + i * 77, day).weather).toBe('blizzard');
        if (day > 1) expect(dayClimate(1000 + i * 77, day - 1).weather).not.toBe('blizzard');
        if (k) expect(day - days[k - 1]).toBeGreaterThanOrEqual(STORM_GAP);
      }
    }
    expect(storms).toBeGreaterThan(40);
  });
  it('leaves the middle of the day and the night alone', () => {
    for (let d = 1; d < 40; d++) for (const h of [0, 3, 12, 15, 20, 23]) if (dayClimate(5, d).weather !== 'blizzard') expect(due(at(5, d, h), { seed: 5, dawn: 0, storm: 0 })).toBeNull();
  });
});
