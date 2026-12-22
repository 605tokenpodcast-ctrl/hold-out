import { describe, expect, it } from 'vitest';
import { Pace, STEPS } from '../src/pace';

const make = (saved: string | null = null, phone = true) => { let v = saved; return { p: new Pace({ get: () => v, set: (x) => { v = x; } }, phone), saved: () => v }; };
/** Runs seconds of frames whose time depends on the step it's on. */
const run = (p: Pace, secs: number, ms: (level: number) => number) => { for (let t = 0; t < secs * 1000;) { const d = p.half ? Math.max(33.3, ms(p.level)) : ms(p.level); p.tick(d); t += d; } };

describe('keeping it smooth', () => {
  it('leaves a device that keeps up alone, and lets a phone climb to full detail', () => {
    const a = make(null, false); run(a.p, 60, () => 16.7); expect(a.p.level).toBe(0);
    const b = make(); expect(b.p.level).toBe(2); run(b.p, 90, () => 16.7); expect(b.p.level).toBe(0);
  });
  it('steps down till frames keep up, stays there, and remembers it', () => {
    const { p, saved } = make(); const cost = (l: number) => Math.max(16.7, 38 - l * 7);
    run(p, 25, cost); expect(cost(p.level)).toBeLessThan(21);
    const at = p.level; run(p, 200, cost);
    expect([at, at + 1]).toContain(p.level); expect(Number(saved())).toBe(p.level);
    expect(make(saved()).p.level).toBe(p.level);
  });
  it('sees a power-saving 30 frames a second for what it is and keeps the detail', () => {
    const { p } = make(); run(p, 60, () => 33.3); expect(p.level).toBe(2); expect(p.half).toBe(false);
  });
  it('never runs off the end', () => {
    const { p } = make(); run(p, 120, (l) => 200 - l * 20); expect(p.level).toBe(STEPS.length - 1);
  });
  it('settles on an even 30 frames a second when the chip hangs every few frames, and tries 60 again another day', () => {
    // As measured on a small Chromebook: quick frames with a long hang every sixth, at every step.
    let v: string | null = null; const store = { get: () => v, set: (x: string) => { v = x; } }, p = new Pace(store, false, 100); let i = 0;
    for (let t = 0; t < 60000;) { const d = p.half ? 33.3 : i++ % 6 === 5 ? 67 : 16.7; p.tick(d); t += d; }
    expect(p.half).toBe(true); expect(p.level).toBeLessThanOrEqual(3);
    expect(p.skip(16.7)).toBe(true); expect(p.skip(33.3)).toBe(false);
    expect(new Pace(store, false, 101).half).toBe(true); expect(new Pace(store, false, 102).half).toBe(false);
    expect(new Pace(store, false, 102).level).toBe(p.level);
  });
});
