import { describe, expect, it } from 'vitest';
import { Backlog, Pace, STEPS, carried, timeFrames } from '../src/pace';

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
  it('starts a slow device near where it will settle, and leaves a quick or a known one alone', () => {
    const slow = make(null, false); slow.p.guess(70); expect(slow.p.half).toBe(true); expect(slow.p.level).toBe(4); expect(slow.saved()).toMatch(/^4h/);
    const quick = make(null, false); quick.p.guess(9); expect(quick.p.level).toBe(0); expect(quick.p.half).toBe(false); expect(quick.p.fresh).toBe(false);
    const known = make('1'); expect(known.p.fresh).toBe(false); known.p.guess(90); expect(known.p.level).toBe(1);
  });
  it('does not take a quick card for a slow one because its first frame made the shaders', () => {
    const time = (...ms: number[]) => { let n = 0; return { ms: timeFrames(() => ms[Math.min(n++, ms.length - 1)]), n }; };
    const pc = time(900, 9), a = make(null, false); a.p.guess(pc.ms); expect(pc.ms).toBe(9); expect(a.p.half).toBe(false); expect(a.p.level).toBe(0);
    expect(time(900, 500, 9).ms).toBe(9); // still at it in the second
    const slow = time(1500, 650), b = make(null, false); b.p.guess(slow.ms); expect(slow.n).toBeLessThanOrEqual(3); expect(b.saved()).toBe('4h0');
    expect(time(3000, 900).n).toBe(2);
  });
  it('measures again a device that saved half speed under the old key, and keeps the rest', () => {
    expect(carried(null, '4h20810')).toBeNull(); expect(carried(null, '1')).toBe('1'); expect(carried('5h3', '1')).toBe('5h3'); expect(carried(null, null)).toBeNull();
  });
  it('at half speed, one rough moment does not cost detail', () => {
    const { p } = make('4h0'); expect(p.half).toBe(true); run(p, 6, () => 33.3); for (let i = 0; i < 40; i++) p.tick(i % 3 ? 33.3 : 66.7); run(p, 6, () => 33.3); expect(p.level).toBe(4);
  });
  it('holds a frame back when the chip falls behind, instead of letting them pile up', () => {
    // Refreshes every 16.7 ms, a frame every other one, each taking the chip `cost` ms.
    const play = (cost: number, held: boolean) => {
      const over: number[] = [], b = new Backlog<number>((m) => over[m] <= now); let now = 0, last = -99, free = 0, n = 0, worst = 0, frames = 0;
      for (let i = 0; i < 1200; i++) { now = i * 1000 / 60; if (now - last < 26 || (held && b.behind(now))) continue; free = Math.max(free, now) + cost; over[n] = free; b.add(now, n++); last = now; worst = Math.max(worst, free - now); frames++; }
      return { worst, frames };
    };
    expect(play(35, false).worst).toBeGreaterThan(800); expect(play(35, true).worst).toBeLessThan(100);
    expect(play(35, true).frames).toBeGreaterThan(540); expect(play(28, true)).toEqual(play(28, false));
  });
  it('is not held up by a mark that never comes back', () => {
    const dropped: number[] = [], b = new Backlog<number>(() => false, (m) => dropped.push(m)); b.add(0, 1);
    expect(b.behind(30)).toBe(false); expect(b.behind(100)).toBe(true); expect(b.behind(1100)).toBe(false); expect(dropped).toEqual([1]);
  });
  it('at half speed, gives up a little detail when frames keep missing their turn', () => {
    const { p } = make('4h0'); let i = 0; for (let t = 0; t < 9000;) { const d = i++ % 4 ? 33.3 : 50; p.tick(d); t += d; } expect(p.level).toBe(5);
    const now = make('4h0'); for (let n = 0; n < 400; n++) now.p.tick(n % 8 ? 33.3 : 50); expect(now.p.level).toBe(4); // but not for one now and then
  });
});
