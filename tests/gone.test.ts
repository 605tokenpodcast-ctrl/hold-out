import { describe, it, expect } from 'vitest';
import { whenGone } from '../src/game/gone';

/** The two calls whenGone makes on a scene's events, as Phaser's emitter answers them. */
const scene = () => {
  const on = new Map<string, Set<() => void>>();
  const list = (e: string) => on.get(e) ?? on.set(e, new Set()).get(e)!;
  return {
    events: { once: (e: string, fn: () => void) => list(e).add(fn), off: (e: string, fn: () => void) => list(e).delete(fn) },
    emit: (e: string) => { for (const fn of [...list(e)]) { list(e).delete(fn); fn(); } },
    waiting: () => [...on.values()].reduce((n, s) => n + s.size, 0),
  };
};

describe('a scene cleans up however it goes away', () => {
  it('when the whole game is destroyed (leaving a run), which sends only destroy', () => {
    const s = scene();
    let n = 0;
    whenGone(s, () => n++);
    expect(n).toBe(0);
    s.emit('destroy');
    expect(n).toBe(1);
    expect(s.waiting()).toBe(0);
  });

  it('when the scene is stopped on its own, and not a second time when the game goes later', () => {
    const s = scene();
    let n = 0;
    whenGone(s, () => n++);
    s.emit('shutdown');
    s.emit('destroy');
    expect(n).toBe(1);
    // Started again, it sets up again.
    whenGone(s, () => n++);
    s.emit('shutdown');
    expect(n).toBe(2);
    expect(s.waiting()).toBe(0);
  });

  it('no clean-up in the game waits for shutdown alone', () => {
    const src = import.meta.glob('../src/game/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(src).length).toBeGreaterThan(30);
    for (const [file, text] of Object.entries(src)) expect(text, file).not.toMatch(/Events\.(SHUTDOWN|DESTROY)\b/);
    expect(src['../src/game/groundLayer.ts']).toMatch(/whenGone\(scene, \(\) => this\.destroy\(\)\)/);
  });
});
