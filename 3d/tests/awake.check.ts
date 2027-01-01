import { afterEach, describe, expect, it, vi } from 'vitest';
import { Awake } from '../src/awake';

/** A page and a phone's lock to go with it. */
function phone(answer: () => boolean = () => true) {
  const heard = new Map<string, Set<() => void>>(), page = { visibilityState: 'visible' as DocumentVisibilityState, addEventListener: (k: string, f: () => void) => { heard.set(k, (heard.get(k) ?? new Set()).add(f)); }, removeEventListener: (k: string, f: () => void) => { heard.get(k)?.delete(f); } };
  const locks: { released: boolean; release(): Promise<void> }[] = [], wake = { request: async () => { if (!answer()) throw new Error('battery low'); const l = { released: false, release: async () => { l.released = true; } }; locks.push(l); return l; } };
  return { page: page as unknown as Document, wake, locks, lit: () => locks.filter((l) => !l.released).length, tell: (k: string) => { for (const f of heard.get(k) ?? []) f(); }, ears: () => [...heard.values()].reduce((a, s) => a + s.size, 0), hide: (v: boolean) => { page.visibilityState = v ? 'hidden' : 'visible'; if (v) for (const l of locks) l.released = true; for (const f of heard.get('visibilitychange') ?? []) f(); } };
}
const soon = () => vi.advanceTimersByTimeAsync(1);
afterEach(() => vi.useRealTimers());

describe('the screen stays lit', () => {
  it('while you play, with one lock however often you touch it, and lets go when the run is left', async () => {
    vi.useFakeTimers(); const p = phone(), a = new Awake(p.wake, p.page); await soon(); expect(p.lit()).toBe(1);
    for (let i = 0; i < 5; i++) p.tell('pointerdown'); await soon(); expect(p.locks.length).toBe(1);
    a.stop(); await soon(); expect(p.lit()).toBe(0); expect(p.ears()).toBe(0); await vi.advanceTimersByTimeAsync(9e6); expect(p.locks.length).toBe(1);
  });
  it('but not for a phone that was put down, till it is touched again', async () => {
    vi.useFakeTimers(); const p = phone(), a = new Awake(p.wake, p.page); await vi.advanceTimersByTimeAsync(4 * 60_000); p.tell('pointerdown'); await vi.advanceTimersByTimeAsync(4 * 60_000); expect(p.lit()).toBe(1);
    await vi.advanceTimersByTimeAsync(2 * 60_000); expect(p.lit()).toBe(0); p.tell('pointerdown'); await soon(); expect(p.lit()).toBe(1); a.stop();
  });
  it('asks again when you come back to the page, and takes no for an answer', async () => {
    vi.useFakeTimers(); let yes = true; const p = phone(() => yes), a = new Awake(p.wake, p.page); await soon(); p.hide(true); await soon(); expect(p.lit()).toBe(0); p.hide(false); await soon(); expect(p.lit()).toBe(1);
    yes = false; p.hide(true); p.hide(false); await soon(); expect(p.lit()).toBe(0); yes = true; p.tell('pointerdown'); await soon(); expect(p.lit()).toBe(1); a.stop();
  });
  it('does nothing where a browser has no such thing', () => { const p = phone(); new Awake(undefined, p.page).stop(); expect(p.ears()).toBe(0); });
  it('lets go of one that comes only after the run was left', async () => { vi.useFakeTimers(); const p = phone(), a = new Awake(p.wake, p.page); a.stop(); await soon(); expect(p.locks.length).toBe(1); expect(p.lit()).toBe(0); });
});
