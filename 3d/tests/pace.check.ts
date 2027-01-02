import { describe, expect, it } from 'vitest';
import { Backlog, Pace, STEPS, STRONG, carried, nowAt, timeFrames } from '../src/pace';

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
  it('does not hold shaders being made against a card that is up to everything, but does against one that is not', () => {
    const spell = (p: Pace, making: boolean) => { for (let t = 0; t < 20000; t += 40) p.tick(Math.max(17, 40 - p.level * 6), making); };
    const a = make(null, false).p; a.guess(9); spell(a, true); expect(a.level).toBe(0); spell(a, false); expect(a.level).toBeGreaterThan(0);
    const b = make(null, false).p; b.guess(25); const was = b.level; spell(b, true); expect(b.level).toBeGreaterThan(was);
    expect(((p) => { spell(p, true); return p.level; })(make('0', false).p)).toBe(0);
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
  it('draws at most 60 a second on a phone, whatever its screen can show, and as many as it can anywhere else', () => {
    const drawn = (hz: number, phone: boolean) => { const p = make(null, phone).p; let last = 0, n = 0; for (let i = 1; i <= hz; i++) { const t = i * 1000 / hz + (i % 2 ? 0.3 : -0.3); if (!p.skip(t - last)) { last = t; n++; } } return n; };
    expect(drawn(60, true)).toBe(60); expect(drawn(120, true)).toBe(60); expect(drawn(144, true)).toBe(72); expect(drawn(90, true)).toBe(90); expect(drawn(120, false)).toBe(120); expect(drawn(144, false)).toBe(144);
  });
  it('starts a slow device near where it will settle, and leaves a quick or a known one alone', () => {
    const slow = make(null, false); slow.p.guess(70); expect(slow.p.half).toBe(true); expect(slow.p.level).toBe(4); expect(slow.saved()).toBe('4'); // (a guess of half speed isn't kept for tomorrow)
    const quick = make(null, false); quick.p.guess(9); expect(quick.p.level).toBe(0); expect(quick.p.half).toBe(false); expect(quick.p.fresh).toBe(false);
    const known = make('1'); expect(known.p.fresh).toBe(false); known.p.guess(90); expect(known.p.level).toBe(1);
  });
  it('does not take a quick card for a slow one because its first frame made the shaders', () => {
    const time = (...ms: number[]) => { let n = 0; return { ms: timeFrames(() => ms[Math.min(n++, ms.length - 1)]), n }; };
    const pc = time(900, 9), a = make(null, false); a.p.guess(pc.ms); expect(pc.ms).toBe(9); expect(a.p.half).toBe(false); expect(a.p.level).toBe(0); expect(pc.n).toBe(2);
    expect(time(900, 500, 9).ms).toBe(9); // still at it in the second
    const slow = time(1500, 650), b = make(null, false); b.p.guess(slow.ms); expect(slow.n).toBeLessThanOrEqual(3); expect(b.p.half).toBe(true);
    expect(time(3000, 900).n).toBe(2);
  });
  it('waits for a card that was asleep to get up to speed before it judges it', () => {
    // As timed on an RTX 2060: 40 to 55 ms a frame at first, 10 to 14 a moment later.
    let spent = 0; const wake = (after: number) => () => { const ms = spent > 900 + after ? 11.7 : 50; spent += spent ? ms : 900; return ms; };
    const a = make(null, false); a.p.guess(timeFrames(wake(800))); expect(a.p.level).toBe(0); expect(a.p.half).toBe(false);
    spent = 0; timeFrames(wake(1e9)); expect(spent).toBeLessThan(900 + 2100); // but not for ever
  });
  it('soon tries a device it guessed slow at full speed, and lets it climb if it was wrong', () => {
    const { p, saved } = make(null, false); p.guess(50); expect(p.half).toBe(true);
    run(p, 8, () => 13.9); expect(p.half).toBe(false);
    run(p, 40, () => 13.9); expect(p.level).toBe(0); expect(saved()).toBe('0');
  });
  it('does not take detail from a quick card for a slow second or two, and soon gives back what it took', () => {
    const { p } = make(null, false); p.guess(11.5); run(p, 4, () => 13.9); run(p, 3.5, () => 27.8); run(p, 20, () => 13.9); expect(p.level).toBe(0);
    run(p, 6, () => 27.8); expect(p.level).toBeGreaterThan(0); run(p, 30, () => 13.9); expect(p.level).toBe(0);
    const not = make(null, false); not.p.guess(11.5); run(not.p, 40, (l) => 40 - l * 5); expect(40 - not.p.level * 5).toBeLessThan(21); // but one that stays slow still goes down
  });
  it('gives it a second try when the first came at a bad moment', () => {
    const { p } = make(null, false); p.guess(50); let t = 0; for (; t < 10000;) { const d = p.half ? 33.3 : 60; p.tick(d); t += d; }
    expect(p.half).toBe(true); run(p, 120, () => 13.9); expect(p.half).toBe(false); expect(p.level).toBe(0);
  });
  it('goes back to an even 30 at once if it guessed right, and stays there', () => {
    const { p, saved } = make(null, false), cost = (l: number) => 60 - l * 5; p.guess(60); let full = 0, t = 0;
    while (t < 90000) { const d = p.half ? 33.3 : cost(p.level); if (!p.half) full += d; p.tick(d); t += d; }
    expect(p.half).toBe(true); expect(saved()).toMatch(/h0$/); expect(full).toBeLessThan(6000);
  });
  it('times a device again once nothing else is going on, and forgets what it took it for (shaders still being made had an RTX 2060 down at half speed and a third of its dots)', () => {
    const a = make(null, false); a.p.guess(60); expect(a.p.level).toBe(4); let told = 0; a.p.changed = () => { told++; };
    a.p.again(9); expect(a.p.level).toBe(0); expect(a.p.half).toBe(false); expect(a.saved()).toBe('0'); expect(told).toBeGreaterThan(0);
    const b = make(null, false); b.p.guess(0); b.p.again(60); expect(b.p.level).toBe(4); expect(b.p.half).toBe(true); expect(b.saved()).toBe('4'); // taken at its name, and found out
    const c = make(null, false); c.p.guess(60); c.p.again(60); expect(c.p.level).toBe(4); expect(c.p.half).toBe(true); // right the first time
    const phone = make(); phone.p.guess(25); phone.p.again(9); expect(phone.p.level).toBe(2); expect(phone.p.half).toBe(false); // where a phone starts
    let spent = 0; timeFrames(() => { spent += 40; return 40; }, 400); expect(spent).toBeLessThanOrEqual(480); // and doesn't stop the game for long
  });
  it('takes nothing away for the slow first seconds of a run, the second as little as the first', () => {
    const again = (told: boolean) => { const { p } = make(null, false); run(p, 20, () => 13.9); if (told) p.begins(); run(p, 2.7, () => 45); run(p, 3, () => 13.9); return p.level; };
    expect(again(true)).toBe(0); expect(again(false)).toBeGreaterThan(0); // (as it was)
    const { p } = make(null, false); p.begins(); run(p, 20, (l) => 45 - l * 9); expect(p.level).toBeGreaterThan(0); // (a card that stays slow is still found out)
  });
  it('knows a strong graphics card by its name, and no weak one', () => {
    for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 (0x00001F08) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (AMD, AMD Radeon RX 6600 (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)']) expect(n).toMatch(STRONG);
    for (const n of ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce MX150 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Apple GPU', 'Adreno (TM) 660', 'Mali-G78', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', '']) expect(n).not.toMatch(STRONG);
  });
  it('measures again a device that had settled low under the old key, and keeps the rest', () => {
    expect(carried(null, '4h20810')).toBeNull(); expect(carried(null, '6')).toBeNull(); expect(carried(null, '0')).toBe('0'); expect(carried(null, '1')).toBe('1'); expect(carried('5h3', '1')).toBe('5h3'); expect(carried(null, null)).toBeNull();
  });
  it('at half speed, one rough moment does not cost detail', () => {
    const { p } = make('4h0'); expect(p.half).toBe(true); run(p, 6, () => 33.3); for (let i = 0; i < 40; i++) p.tick(i % 3 ? 33.3 : 66.7); run(p, 6, () => 33.3); expect(p.level).toBe(4);
  });
  it('gets up from the lowest step again though the game itself makes a frame late now and then', () => {
    // A phone whose chip could do more, with a late frame or two in every window (the game's own work, the same at every step).
    for (const [saved, on, off] of [['6', 16.7, 50], ['6h0', 33.3, 66.7]] as const) {
      const { p } = make(saved); let i = 0; for (let t = 0; t < 240000;) { const d = i++ % 22 ? on : off; p.tick(d); t += d; } expect(p.level).toBeLessThanOrEqual(2);
    }
  });
  it('tries a step that turns out too much once, and then leaves it', () => {
    const { p } = make('6'); let i = 0, slow = 0, t = 0; // (the fourth step and below keep up but for a hitch; above it every other frame is late)
    for (; t < 600000;) { const d = i++ % 22 === 0 ? 50 : p.level < 3 && i % 2 ? 33.3 : 16.7; if (p.level < 3) slow += d; p.tick(d); t += d; } expect(p.level).toBe(3); expect(slow).toBeLessThan(8000);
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
it('tells a player how finely the game is drawn, and how smoothly once that is known', () => {
  const { p } = make('6'); expect(nowAt(p)).toBe('Detail now: 1 of 7. It sets itself by what your device can keep up with.');
  run(p, 6, () => 16.7); expect(nowAt(p)).toBe('Detail now: 1 of 7, 60 pictures a second. It sets itself by what your device can keep up with.');
});
